import {
	App,
	type ButtonComponent,
	Editor,
	Notice,
	Platform,
	Plugin,
	PluginSettingTab,
	Setting,
	type TFile,
	type WorkspaceLeaf,
} from "obsidian";

import type { TranscriptResponse } from "src/transcript/types";
import { fetchTranscript } from "src/youtube/fetch";
import type { TranscriptConfig } from "src/youtube/types";

import { isValidYouTubeUrl } from "src/youtube/url";
import { normalizeBaseUrl } from "src/video2knowledge/client";
import {
	checkLocalServiceConnection,
	formatLocalServiceConnectionResult,
	type LocalServiceConnectionResult,
} from "src/video2knowledge/connection-check";

import {
	DEFAULT_ASR_SETTINGS,
	InsertAsrTranscriptCommand,
	normalizeAsrWhisperModel,
	type InsertAsrTranscriptSettings,
} from "./commands/insert-asr-transcript";
import { InsertDeepSeekSummaryCommand } from "./commands/insert-deepseek-summary";
import { InsertTranscriptCommand } from "./commands/insert-transcript";
import { getSelectedText } from "./editor-extensions";
import { obsidianHttp } from "./http";
import {
	createTrackedLocalTaskProgressFactory,
	LocalTaskStatusTracker,
} from "./local-task-progress";
import { PromptModal } from "./modals/prompt-modal";
import { parseTimestampInterval } from "./timestamp-interval";
import { obsidianVideo2KnowledgeTransport } from "./video2knowledge-transport";
import { TRANSCRIPT_TYPE_VIEW, TranscriptView } from "./views/transcript-view";

type OpenLocation = "right-sidebar" | "left-sidebar" | "tab" | "split";

const connectionAdvice: Record<LocalServiceConnectionResult["kind"], string> = {
	connected:
		"Ready for local tasks. This check does not test models or credentials.",
	"invalid-url":
		"Enter the HTTP address shown by the local app, without a path or credentials.",
	unreachable:
		"Start Video2Knowledge on this computer and check the port shown in the app.",
	"http-error": "Check the local service status and port, then test again.",
	incompatible:
		"Verify that this port belongs to a compatible Video2Knowledge service.",
};

interface YTranscriptSettings extends InsertAsrTranscriptSettings {
	timestampMod: number;
	lang: string;
	country: string;
	openLocation: OpenLocation;
}

export const DEFAULT_SETTINGS: YTranscriptSettings = {
	timestampMod: 5,
	lang: "en",
	country: "EN",
	openLocation: "right-sidebar",
	...DEFAULT_ASR_SETTINGS,
};

// Keep invalid drafts out of data.json and fail closed until the address is valid.
function savedServiceAddress(value: string): string {
	try {
		normalizeBaseUrl(value);
		return value.trim();
	} catch {
		return "";
	}
}

export default class YTranscriptPlugin extends Plugin {
	settings!: YTranscriptSettings;
	private generation = 0;
	private readonly openingLeaves = new WeakSet<WorkspaceLeaf>();
	private pendingSave = Promise.resolve();
	private settingsTab?: YTranscriptSettingTab;
	private insertTranscriptCommand!: InsertTranscriptCommand;
	private insertAsrTranscriptCommand!: InsertAsrTranscriptCommand;
	private insertLocalTranscriptCommand!: InsertAsrTranscriptCommand;
	private insertDeepSeekSummaryCommand!: InsertDeepSeekSummaryCommand;

	private createTaskProgressFactory() {
		if (!Platform.isDesktopApp) return;
		const statusBarItem = this.addStatusBarItem();
		statusBarItem.setAttribute("role", "status");
		statusBarItem.setAttribute("aria-live", "polite");
		statusBarItem.setCssStyles({ display: "none" });
		return createTrackedLocalTaskProgressFactory(
			new LocalTaskStatusTracker({
				setMessage: (message) => statusBarItem.setText(message),
				setVisible: (visible) => {
					statusBarItem.setCssStyles({
						display: visible ? "" : "none",
					});
				},
			}),
		);
	}

	async onload() {
		const generation = this.generation;
		const currentFile = (
			ctx: { file: TFile | null; editor?: Editor },
			editor: Editor,
		) =>
			this.generation === generation &&
			(!("editor" in ctx) || ctx.editor === editor)
				? ctx.file
				: null;
		const busyNotes = new Set<string>();
		const localAction =
			(
				command: () =>
					| InsertAsrTranscriptCommand
					| InsertDeepSeekSummaryCommand,
			) =>
			async (
				editor: Editor,
				ctx: { file: TFile | null; editor?: Editor },
			) => {
				if (generation !== this.generation) return;
				const path = ctx.file?.path;
				if (path && busyNotes.has(path)) {
					new Notice(
						"A local task is already running for this note. Finish it or stop waiting first.",
					);
					return;
				}
				if (path) busyNotes.add(path);
				try {
					await command().execute(editor, ctx.file, () =>
						currentFile(ctx, editor),
					);
				} finally {
					if (path) busyNotes.delete(path);
				}
			};
		await this.loadSettings();
		if (generation !== this.generation) return;
		const createProgress = this.createTaskProgressFactory();
		this.insertTranscriptCommand = new InsertTranscriptCommand(this);
		this.insertAsrTranscriptCommand = new InsertAsrTranscriptCommand({
			app: this.app,
			settings: this.settings,
			createProgress,
		});
		this.insertLocalTranscriptCommand = new InsertAsrTranscriptCommand({
			app: this.app,
			settings: this.settings,
			sourceMode: "supported",
			createProgress,
		});
		this.insertDeepSeekSummaryCommand = new InsertDeepSeekSummaryCommand({
			app: this.app,
			settings: this.settings,
			createProgress,
		});

		this.registerView(
			TRANSCRIPT_TYPE_VIEW,
			(leaf) => new TranscriptView(leaf, this),
		);

		this.addCommand({
			id: "transcript-from-text",
			name: "Get YouTube transcript from selected url",
			editorCallback: (editor: Editor) => {
				const url = getSelectedText(editor).trim();
				this.openView(url);
			},
		});

		this.addCommand({
			id: "transcript-from-prompt",
			name: "Get YouTube transcript from url prompt",
			callback: async () => {
				const prompt = new PromptModal(this.app);
				const url = await new Promise<string>((resolve) =>
					prompt.openAndGetValue(resolve, () => resolve("")),
				);
				if (url && generation === this.generation) {
					await this.openView(url);
				}
			},
		});

		this.addCommand({
			id: "insert-youtube-transcript",
			name: "Insert YouTube transcript",
			editorCallback: async (editor, ctx) => {
				await this.insertTranscriptCommand.execute(
					editor,
					ctx.file,
					() => currentFile(ctx, editor),
				);
			},
		});

		this.addCommand({
			id: "insert-youtube-transcript-local-asr",
			name: "Insert YouTube transcript using local ASR",
			editorCallback: localAction(() => this.insertAsrTranscriptCommand),
		});

		this.addCommand({
			id: "insert-video-transcript-local",
			name: "Insert video transcript using local service",
			editorCallback: localAction(
				() => this.insertLocalTranscriptCommand,
			),
		});

		this.addCommand({
			id: "insert-youtube-deepseek-summary",
			name: "Insert DeepSeek summary using local service",
			editorCallback: localAction(
				() => this.insertDeepSeekSummaryCommand,
			),
		});

		this.settingsTab = new YTranscriptSettingTab(this.app, this);
		this.addSettingTab(this.settingsTab);
	}

	async getTranscript(
		url: string,
		config?: Partial<TranscriptConfig>,
	): Promise<TranscriptResponse> {
		return fetchTranscript(url, obsidianHttp, {
			lang: config?.lang ?? this.settings.lang,
			country: config?.country ?? this.settings.country,
		});
	}

	async openView(url: string) {
		if (!url) {
			new Notice("No YouTube URL provided.");
			return;
		}
		if (!isValidYouTubeUrl(url)) {
			new Notice("Not a valid YouTube URL.");
			return;
		}

		const generation = this.generation;
		const notice = new Notice("Fetching transcript…", 0);
		let leaf: WorkspaceLeaf | undefined;
		try {
			const transcript = await this.getTranscript(url);
			if (generation !== this.generation) return;
			const { workspace } = this.app;
			leaf = this.findRestoredSidebar();
			if (leaf) {
				this.openingLeaves.add(leaf);
				await workspace.revealLeaf(leaf);
				if (generation !== this.generation) return;
				// A restored view can acquire content while Obsidian loads it.
				if (this.isEmptySidebar(leaf)) {
					leaf.setEphemeralState({ url, transcript });
					return;
				}
				this.openingLeaves.delete(leaf);
			}
			leaf = this.getOpenLeaf();
			this.openingLeaves.add(leaf);
			await leaf.setViewState({ type: TRANSCRIPT_TYPE_VIEW });
			if (generation !== this.generation) return;
			await workspace.revealLeaf(leaf);
			if (generation !== this.generation) return;
			leaf.setEphemeralState({ url, transcript });
		} catch (err) {
			if (generation !== this.generation) return;
			const message =
				err instanceof Error ? err.message : "Unknown error";
			new Notice(`Failed to fetch transcript: ${message}`);
		} finally {
			if (leaf) this.openingLeaves.delete(leaf);
			notice.hide();
		}
	}

	private findRestoredSidebar(): WorkspaceLeaf | undefined {
		const { openLocation } = this.settings;
		if (openLocation === "tab" || openLocation === "split") return;
		return this.app.workspace
			.getLeavesOfType(TRANSCRIPT_TYPE_VIEW)
			.find(
				(leaf) =>
					!this.openingLeaves.has(leaf) &&
					this.isEmptySidebar(leaf, true),
			);
	}

	private isEmptySidebar(
		leaf: WorkspaceLeaf,
		allowDeferred = false,
	): boolean {
		const { workspace } = this.app;
		const { openLocation } = this.settings;
		const root = leaf.getRoot();
		const sameSide =
			(openLocation === "left-sidebar" && root === workspace.leftSplit) ||
			(openLocation === "right-sidebar" && root === workspace.rightSplit);
		if (!sameSide) return false;
		if (leaf.getViewState().pinned) return false;
		if (leaf.view instanceof TranscriptView)
			return leaf.view.videoTitle === undefined;
		return (
			allowDeferred && "isDeferred" in leaf && leaf.isDeferred === true
		);
	}

	private getOpenLeaf(): WorkspaceLeaf {
		const { workspace } = this.app;
		switch (this.settings.openLocation) {
			case "left-sidebar":
				return workspace.getLeftLeaf(false)!;
			case "tab":
				return workspace.getLeaf("tab");
			case "split":
				return workspace.getLeaf("split", "vertical");
			case "right-sidebar":
			default:
				return workspace.getRightLeaf(false)!;
		}
	}

	onunload() {
		// Invalidate pending work and let Obsidian restore the user's layout.
		this.generation++;
		this.settingsTab?.hide();
	}

	async loadSettings() {
		this.settings = Object.assign(
			{},
			DEFAULT_SETTINGS,
			await this.loadData(),
		);
		this.settings.timestampMod =
			parseTimestampInterval(this.settings.timestampMod) ??
			DEFAULT_SETTINGS.timestampMod;
		this.settings.video2KnowledgeBaseUrl = savedServiceAddress(
			this.settings.video2KnowledgeBaseUrl,
		);
	}

	saveSettings(): Promise<void> {
		const snapshot = { ...this.settings };
		this.pendingSave = this.pendingSave
			.then(() => this.saveData(snapshot))
			.catch(() => {
				new Notice("Could not save Video2Knowledge settings.");
			});
		return this.pendingSave;
	}
}

export class YTranscriptSettingTab extends PluginSettingTab {
	plugin: YTranscriptPlugin;
	private stopCheck?: () => void;

	constructor(app: App, plugin: YTranscriptPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	hide(): void {
		this.stopCheck?.();
		this.stopCheck = undefined;
	}

	display(): void {
		this.hide();
		const { containerEl } = this;
		containerEl.empty();
		new Setting(containerEl).setName("YouTube captions").setHeading();
		containerEl.createEl("p", {
			text: "Open a note, run Insert YouTube transcript from the command palette and confirm a public YouTube link. No local service is required.",
		});

		new Setting(containerEl)
			.setName("Timestamp interval")
			.setDesc("Lines per timestamp. Use 1 to timestamp every line.")
			.addText((text) => {
				text.setValue(String(this.plugin.settings.timestampMod));
				text.inputEl.inputMode = "numeric";
				text.inputEl.addEventListener("change", async () => {
					const interval = parseTimestampInterval(text.inputEl.value);
					const previous = this.plugin.settings.timestampMod;
					text.setValue(String(interval ?? previous));
					if (interval === null) {
						new Notice(
							"Enter a positive whole number for the timestamp interval.",
						);
						return;
					}
					if (interval === previous) return;
					this.plugin.settings.timestampMod = interval;
					await this.plugin.saveSettings();
				});
			});

		new Setting(containerEl)
			.setName("Language")
			.setDesc("Preferred transcript language")
			.addText((text) =>
				text
					.setValue(this.plugin.settings.lang)
					.onChange(async (value) => {
						this.plugin.settings.lang = value;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName("Country")
			.setDesc("Preferred transcript country code")
			.addText((text) =>
				text
					.setValue(this.plugin.settings.country)
					.onChange(async (value) => {
						this.plugin.settings.country = value;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName("Open transcript in")
			.setDesc("Where to open the transcript view")
			.addDropdown((dropdown) =>
				dropdown
					.addOptions({
						"right-sidebar": "Right sidebar",
						"left-sidebar": "Left sidebar",
						tab: "New tab",
						split: "Split (right)",
					})
					.setValue(this.plugin.settings.openLocation)
					.onChange(async (value) => {
						this.plugin.settings.openLocation =
							value as OpenLocation;
						await this.plugin.saveSettings();
					}),
			);

		if (!Platform.isDesktopApp) return;

		new Setting(containerEl)
			.setName("Local service (optional)")
			.setHeading();
		containerEl.createEl("p", {
			text: "For Bilibili or speech recognition, start Video2Knowledge on this computer, enter its address below and test the connection. Then run Insert video transcript using local service.",
		});
		containerEl.createEl("p", {
			text: "DeepSeek summaries send transcript text to DeepSeek and may incur charges. Configure the account in the local service only.",
		});
		const initial =
			"Check the service identity and version without starting a task.";
		let checkButton: ButtonComponent;
		new Setting(containerEl)
			.setName("Local ASR service URL")
			.setDesc(
				"Loopback URL of the local Video2Knowledge service, for example http://127.0.0.1:8000.",
			)
			.addText((text) =>
				text
					.setValue(this.plugin.settings.video2KnowledgeBaseUrl)
					.onChange(async (value) => {
						this.stopCheck?.();
						this.stopCheck = undefined;
						checkButton.setDisabled(false);
						const address = savedServiceAddress(value);
						check.setDesc(
							address ? initial : connectionAdvice["invalid-url"],
						);
						this.plugin.settings.video2KnowledgeBaseUrl = address;
						await this.plugin.saveSettings();
					}),
			);

		const check = new Setting(containerEl)
			.setName("Test local service")
			.setDesc(initial)
			.addButton((button) => {
				checkButton = button;
				button.setButtonText("Test connection").onClick(async () => {
					if (this.stopCheck) return;
					const baseUrl = this.plugin.settings.video2KnowledgeBaseUrl;
					button.setDisabled(true);
					check.setDesc("Checking local service…");
					let stop!: () => void;
					let timer!: ReturnType<typeof setTimeout>;
					const deadline = new Promise<"timeout" | "cancelled">(
						(resolve) => {
							timer = setTimeout(() => resolve("timeout"), 8000);
							stop = () => resolve("cancelled");
						},
					);
					this.stopCheck = stop;
					const result = await Promise.race([
						checkLocalServiceConnection(
							baseUrl,
							obsidianVideo2KnowledgeTransport,
						),
						deadline,
					]);
					clearTimeout(timer);
					if (this.stopCheck !== stop || result === "cancelled")
						return;
					this.stopCheck = undefined;
					button.setDisabled(false);
					const message =
						result === "timeout"
							? "Connection check timed out."
							: formatLocalServiceConnectionResult(result);
					const advice =
						result === "timeout"
							? "Check the service and port, then test again."
							: connectionAdvice[result.kind];
					check.setDesc(message + " " + advice);
					new Notice(message);
				});
			});

		new Setting(containerEl)
			.setName("Local ASR model")
			.setDesc(
				"Whisper model for local transcription; leave empty to use base.",
			)
			.addText((text) =>
				text
					.setValue(this.plugin.settings.asrWhisperModel)
					.onChange(async (value) => {
						this.plugin.settings.asrWhisperModel =
							normalizeAsrWhisperModel(value);
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName("Prefer platform subtitles")
			.setDesc(
				"Use the platform transcript first and transcribe locally only when none is available.",
			)
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.asrPreferSubtitles)
					.onChange(async (value) => {
						this.plugin.settings.asrPreferSubtitles = value;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName("Use GPU")
			.setDesc("Use the local NVIDIA GPU for local transcription.")
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.asrUseGpu)
					.onChange(async (value) => {
						this.plugin.settings.asrUseGpu = value;
						await this.plugin.saveSettings();
					}),
			);
	}
}
