import { App, Editor, Notice, Platform, type TFile } from "obsidian";

import { Video2KnowledgeClient } from "src/video2knowledge/client";
import { SummaryRunner } from "src/video2knowledge/summary-runner";
import {
	SummaryRunError,
	Video2KnowledgeClientError,
	type BilibiliPagesPreview,
	type MarkdownSummary,
	type StartSummaryRequest,
	type TranscriptionTask,
} from "src/video2knowledge/types";
import {
	parseLocalVideoUrl,
	extractSupportedVideoUrlFromText,
} from "src/video2knowledge/video-url";

import {
	getDefaultBilibiliPages,
	type InsertAsrTranscriptSettings,
} from "./insert-asr-transcript";
import { getSelectedText } from "../editor-extensions";
import { getSourceUrlFromFrontmatter } from "../frontmatter";
import {
	createLocalTaskClient,
	UnconfirmedSubmissionError,
} from "../local-task-client";
import {
	createLocalTaskProgress,
	serviceCheckNotice,
	NOTE_CHANGED_BEFORE_SUBMISSION,
	type LocalTaskProgress,
	type LocalTaskProgressFactory,
} from "../local-task-progress";
import { BilibiliPagesModal } from "../modals/bilibili-pages-modal";
import { PromptModal } from "../modals/prompt-modal";
import {
	previewManagedWrite,
	replaceSummaryRegion,
} from "../transcript-region";
import { obsidianVideo2KnowledgeTransport } from "../video2knowledge-transport";

export interface SummaryRunnerLike {
	run(
		request: StartSummaryRequest,
		options?: {
			isCancelled?: () => boolean;
			onProgress?: (task: TranscriptionTask) => void;
		},
	): Promise<MarkdownSummary>;
}

export interface InsertDeepSeekSummaryContext {
	app: App;
	settings: InsertAsrTranscriptSettings;
	createRunner?: (baseUrl: string) => SummaryRunnerLike;
	showNotice?: (message: string, duration?: number) => void;
	createProgress?: LocalTaskProgressFactory;
	isDesktopApp?: () => boolean;
	previewBilibiliPages?: (
		baseUrl: string,
		videoUrl: string,
	) => Promise<BilibiliPagesPreview>;
	selectBilibiliPages?: (
		preview: BilibiliPagesPreview,
		defaultPages: number[],
	) => Promise<number[] | null>;
}

const MOBILE_MESSAGE =
	"DeepSeek summary requires Obsidian desktop and a running local Video2Knowledge service.";
const NO_TARGET_MESSAGE = "DeepSeek summary failed: no target note is open.";
const NOT_SUPPORTED_MESSAGE = "Not a supported YouTube or Bilibili URL.";
const TARGET_CHANGED_MESSAGE =
	"DeepSeek summary stopped: the target note changed; local waiting stopped, and the backend task may still be running.";
const CANCELLED_MESSAGE =
	"DeepSeek summary stopped local waiting; the backend task may still be running.";
const SUCCESS_MESSAGE = "DeepSeek summary inserted.";
const UNKNOWN_MESSAGE = "DeepSeek summary failed unexpectedly.";
const INVALID_BASE_URL_MESSAGE =
	"Local summary service URL is invalid; use a loopback http URL.";
const TRANSPORT_MESSAGE = "Cannot reach the local Video2Knowledge service.";
const INCOMPATIBLE_MESSAGE =
	"Local summary service returned an incompatible response.";
const BILIBILI_PREVIEW_INCOMPATIBLE_MESSAGE =
	"Local service returned incompatible Bilibili video-part data.";
const CONFIG_MESSAGE =
	"Local service rejected the request. Check the video URL and DeepSeek configuration in Video2Knowledge.";
const FAILED_MESSAGE = "DeepSeek summary task failed in the local service.";
const TIMEOUT_MESSAGE =
	"DeepSeek summary timed out; the backend task may still be running.";
const INSERT_FAILED_PREFIX = "DeepSeek summary was not inserted: ";

interface TargetKey {
	path: string;
}

async function defaultPreviewBilibiliPages(
	baseUrl: string,
	videoUrl: string,
): Promise<BilibiliPagesPreview> {
	return new Video2KnowledgeClient({
		transport: obsidianVideo2KnowledgeTransport,
		baseUrl,
	}).previewBilibiliPages(videoUrl);
}

function mapRunFailure(error: unknown): string {
	if (error instanceof UnconfirmedSubmissionError) return error.message;
	if (error instanceof Video2KnowledgeClientError) {
		switch (error.kind) {
			case "invalid-base-url":
				return INVALID_BASE_URL_MESSAGE;
			case "transport-error":
				return TRANSPORT_MESSAGE;
			case "http-error":
				if (error.status === 400 || error.status === 401) {
					return CONFIG_MESSAGE;
				}
				return typeof error.status === "number"
					? "Local summary service request failed (HTTP " +
							error.status +
							")."
					: UNKNOWN_MESSAGE;
			case "invalid-json":
			case "protocol-error":
				return INCOMPATIBLE_MESSAGE;
			default:
				return UNKNOWN_MESSAGE;
		}
	}
	if (error instanceof SummaryRunError) {
		switch (error.kind) {
			case "failed":
				return FAILED_MESSAGE;
			case "timeout":
				return TIMEOUT_MESSAGE;
			case "cancelled":
				return CANCELLED_MESSAGE;
			default:
				return UNKNOWN_MESSAGE;
		}
	}
	return UNKNOWN_MESSAGE;
}

function mapBilibiliPreviewFailure(error: unknown): string {
	if (error instanceof Video2KnowledgeClientError) {
		switch (error.kind) {
			case "invalid-base-url":
				return INVALID_BASE_URL_MESSAGE;
			case "transport-error":
				return TRANSPORT_MESSAGE;
			case "http-error":
				return typeof error.status === "number"
					? "Could not load Bilibili video parts (HTTP " +
							error.status +
							")."
					: UNKNOWN_MESSAGE;
			case "invalid-json":
			case "protocol-error":
				return BILIBILI_PREVIEW_INCOMPATIBLE_MESSAGE;
			default:
				return UNKNOWN_MESSAGE;
		}
	}
	return UNKNOWN_MESSAGE;
}

export class InsertDeepSeekSummaryCommand {
	private readonly app: App;
	private readonly settings: InsertAsrTranscriptSettings;
	private readonly createRunner?: (baseUrl: string) => SummaryRunnerLike;
	private readonly showNotice: (message: string, duration?: number) => void;
	private readonly createProgress: LocalTaskProgressFactory;
	private readonly isDesktopApp: () => boolean;
	private readonly previewBilibiliPages: (
		baseUrl: string,
		videoUrl: string,
	) => Promise<BilibiliPagesPreview>;
	private readonly selectBilibiliPages: (
		preview: BilibiliPagesPreview,
		defaultPages: number[],
	) => Promise<number[] | null>;
	private readonly inFlight = new Map<string, number>();
	private sequence = 0;

	constructor(context: InsertDeepSeekSummaryContext) {
		this.app = context.app;
		this.settings = context.settings;
		this.createRunner = context.createRunner;
		this.showNotice =
			context.showNotice ??
			((message, duration) => new Notice(message, duration));
		this.createProgress = context.createProgress ?? createLocalTaskProgress;
		this.isDesktopApp =
			context.isDesktopApp ?? (() => Platform.isDesktopApp);
		this.previewBilibiliPages =
			context.previewBilibiliPages ?? defaultPreviewBilibiliPages;
		this.selectBilibiliPages =
			context.selectBilibiliPages ??
			((preview, defaultPages) =>
				new BilibiliPagesModal(
					this.app,
					preview,
					defaultPages,
					"Summarize selected parts",
				).openAndGetValue());
	}

	async execute(
		editor: Editor,
		targetFile: TFile | null = null,
		getCurrentFile: () => TFile | null = () => targetFile,
	): Promise<void> {
		if (!this.isDesktopApp()) {
			this.showNotice(MOBILE_MESSAGE);
			return;
		}
		if (!targetFile) {
			this.showNotice(NO_TARGET_MESSAGE);
			return;
		}

		const target: TargetKey = { path: targetFile.path };
		const requestId = this.nextRequestId(target);
		let editorSnapshot: string | null = null;
		let progress: LocalTaskProgress | null = null;
		let submissionAttempted = false;
		let requestStage: "prepare" | "bilibili-preview" | "summary" =
			"prepare";

		try {
			editorSnapshot = editor.getValue();
			const preview = previewManagedWrite(editor, "summary");
			if (preview.error) {
				this.showNotice(INSERT_FAILED_PREFIX + preview.error);
				return;
			}
			const confirmed = await this.getUrlWithConfirmation(
				editor,
				targetFile,
				preview.replace,
			);
			if (!confirmed) return;
			const video = parseLocalVideoUrl(confirmed);
			if (!video) {
				this.showNotice(NOT_SUPPORTED_MESSAGE);
				return;
			}
			const { source, url } = video;
			if (!this.isStillInFlight(target, requestId)) return;
			if (
				this.isTargetStale(targetFile, target, getCurrentFile) ||
				editor.getValue() !== editorSnapshot
			) {
				this.showNotice(NOTE_CHANGED_BEFORE_SUBMISSION);
				return;
			}

			const snapshot = editorSnapshot;
			const baseUrl = this.settings.video2KnowledgeBaseUrl;
			let bilibiliPages: number[] | undefined;
			if (source === "bilibili") {
				requestStage = "bilibili-preview";
				const preview = await this.previewBilibiliPages(baseUrl, url);
				if (!this.isStillInFlight(target, requestId)) return;
				if (
					this.isTargetStale(targetFile, target, getCurrentFile) ||
					editor.getValue() !== snapshot
				) {
					this.showNotice(NOTE_CHANGED_BEFORE_SUBMISSION);
					return;
				}
				if (preview.totalPages === 1) {
					bilibiliPages = [preview.pages[0].page];
				} else {
					const selectedPages = await this.selectBilibiliPages(
						preview,
						getDefaultBilibiliPages(preview, url),
					);
					if (!selectedPages) return;
					bilibiliPages = selectedPages;
					if (!this.isStillInFlight(target, requestId)) return;
					if (
						this.isTargetStale(
							targetFile,
							target,
							getCurrentFile,
						) ||
						editor.getValue() !== snapshot
					) {
						this.showNotice(NOTE_CHANGED_BEFORE_SUBMISSION);
						return;
					}
				}
			}
			requestStage = "summary";
			if (baseUrl !== this.settings.video2KnowledgeBaseUrl) {
				this.showNotice(
					"The service address changed. No task was submitted.",
				);
				return;
			}
			const customRunner = this.createRunner?.(baseUrl);
			progress = this.createProgress("summary");
			const isCancelled = () =>
				progress?.isCancelled() === true ||
				baseUrl !== this.settings.video2KnowledgeBaseUrl ||
				!this.isStillInFlight(target, requestId) ||
				this.isTargetStale(targetFile, target, getCurrentFile) ||
				editor.getValue() !== snapshot;

			// Injected runners own submission and cannot report the POST boundary.
			submissionAttempted = !!customRunner;
			const runner =
				customRunner ??
				new SummaryRunner({
					client: createLocalTaskClient(
						baseUrl,
						() =>
							progress?.requestRetry?.() ??
							Promise.resolve(false),
						isCancelled,
						undefined,
						() => {
							submissionAttempted = true;
							progress?.submitting?.();
						},
					),
				});
			const summary = await runner.run(
				this.buildRequest(url, bilibiliPages),
				{
					isCancelled,
					onProgress: (task) => progress?.update(task),
				},
			);

			if (!this.isStillInFlight(target, requestId)) return;
			if (
				this.isTargetStale(targetFile, target, getCurrentFile) ||
				editor.getValue() !== snapshot
			) {
				this.showNotice(TARGET_CHANGED_MESSAGE);
				return;
			}

			if (
				progress.isCancelled() ||
				baseUrl !== this.settings.video2KnowledgeBaseUrl
			) {
				this.showNotice(CANCELLED_MESSAGE);
				return;
			}
			const insertResult: { error: string | null } = { error: null };
			replaceSummaryRegion(editor, summary.text, (reason) => {
				insertResult.error = reason;
			});
			if (insertResult.error) {
				this.showNotice(INSERT_FAILED_PREFIX + insertResult.error);
				return;
			}
			this.showNotice(SUCCESS_MESSAGE);
		} catch (error) {
			if (!this.isStillInFlight(target, requestId)) return;
			if (
				this.isTargetStale(targetFile, target, getCurrentFile) ||
				(editorSnapshot !== null &&
					editor.getValue() !== editorSnapshot)
			) {
				this.showNotice(
					submissionAttempted
						? TARGET_CHANGED_MESSAGE
						: NOTE_CHANGED_BEFORE_SUBMISSION,
				);
				return;
			}
			if (!submissionAttempted && progress) {
				const notice = serviceCheckNotice(
					error,
					progress.isCancelled(),
				);
				if (notice) {
					this.showNotice(notice);
					return;
				}
			}
			if (progress?.isCancelled()) {
				this.showNotice(CANCELLED_MESSAGE);
				return;
			}
			this.showNotice(
				requestStage === "bilibili-preview"
					? mapBilibiliPreviewFailure(error)
					: mapRunFailure(error),
			);
		} finally {
			if (this.isStillInFlight(target, requestId))
				this.inFlight.delete(target.path);
			progress?.close();
		}
	}

	private async getUrlWithConfirmation(
		editor: Editor,
		targetFile: TFile,
		replace: boolean,
	): Promise<string | null> {
		const detectedUrl = await this.detectUrl(editor, targetFile);
		try {
			const prompt = new PromptModal(
				this.app,
				detectedUrl || undefined,
				"Video URL",
				{ path: targetFile.path, action: "summary", replace },
			);
			const userUrl = await new Promise<string>((resolve) => {
				prompt.openAndGetValue(resolve, () => resolve(""));
			});
			return userUrl.trim() || null;
		} catch {
			return null;
		}
	}

	private async detectUrl(
		editor: Editor,
		targetFile: TFile,
	): Promise<string | null> {
		const frontmatterUrl = getSourceUrlFromFrontmatter(
			this.app,
			targetFile,
		);
		if (frontmatterUrl) {
			return (
				extractSupportedVideoUrlFromText(frontmatterUrl) ??
				frontmatterUrl
			);
		}

		try {
			const selectedText = editor.somethingSelected()
				? editor.getSelection()
				: getSelectedText(editor);
			const selectionUrl = extractSupportedVideoUrlFromText(selectedText);
			if (selectionUrl) return selectionUrl;
		} catch {
			// Continue to clipboard when editor selection lookup fails.
		}

		try {
			return extractSupportedVideoUrlFromText(
				await navigator.clipboard.readText(),
			);
		} catch {
			return null;
		}
	}

	private buildRequest(
		videoUrl: string,
		bilibiliPages?: number[],
	): StartSummaryRequest {
		const request: StartSummaryRequest = {
			videoUrl,
			processingMode: "reuse",
			preferSubtitles: this.settings.asrPreferSubtitles,
			whisperModel: this.settings.asrWhisperModel.trim() || "base",
			useGpu: this.settings.asrUseGpu,
		};
		if (bilibiliPages !== undefined) {
			request.bilibiliPages = bilibiliPages;
		}
		return request;
	}

	private nextRequestId(target: TargetKey): number {
		const id = ++this.sequence;
		this.inFlight.set(target.path, id);
		return id;
	}

	private isStillInFlight(target: TargetKey, requestId: number): boolean {
		return this.inFlight.get(target.path) === requestId;
	}

	private isTargetStale(
		targetFile: TFile,
		target: TargetKey,
		getCurrentFile: () => TFile | null,
	): boolean {
		return (
			getCurrentFile() !== targetFile || targetFile.path !== target.path
		);
	}
}
