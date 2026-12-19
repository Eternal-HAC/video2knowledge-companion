import {
	App,
	type ButtonComponent,
	Editor,
	Notice,
	Platform,
	Plugin,
	PluginSettingTab,
	Setting,
	type SettingDefinitionBase,
	type TextComponent,
	type TFile,
	type WorkspaceLeaf,
} from "obsidian";

import { isRecord } from "src/is-record";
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
				this.openView(url).catch(() => {
					if (generation === this.generation)
						new Notice("Could not open the transcript panel.");
				});
			},
		});

		this.addCommand({
			id: "transcript-from-prompt",
			name: "Get YouTube transcript from url prompt",
			callback: () => {
				this.openFromPrompt(generation).catch(() => {
					if (generation === this.generation)
						new Notice("Could not open the transcript panel.");
				});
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

	private async openFromPrompt(generation: number): Promise<void> {
		const prompt = new PromptModal(this.app);
		const url = await new Promise<string>((resolve) => {
			prompt.openAndGetValue(resolve, () => resolve(""));
		});
		if (url && generation === this.generation) await this.openView(url);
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
		const data: unknown = await this.loadData();
		const saved = isRecord(data) ? data : {};
		const {
			lang,
			country,
			openLocation,
			video2KnowledgeBaseUrl,
			asrWhisperModel,
			asrPreferSubtitles,
			asrUseGpu,
		} = saved;
		this.settings = {
			timestampMod:
				parseTimestampInterval(saved.timestampMod) ??
				DEFAULT_SETTINGS.timestampMod,
			lang: typeof lang === "string" ? lang : DEFAULT_SETTINGS.lang,
			country:
				typeof country === "string"
					? country
					: DEFAULT_SETTINGS.country,
			openLocation:
				openLocation === "left-sidebar" ||
				openLocation === "right-sidebar" ||
				openLocation === "tab" ||
				openLocation === "split"
					? openLocation
					: DEFAULT_SETTINGS.openLocation,
			video2KnowledgeBaseUrl:
				video2KnowledgeBaseUrl === undefined
					? DEFAULT_SETTINGS.video2KnowledgeBaseUrl
					: typeof video2KnowledgeBaseUrl === "string"
						? savedServiceAddress(video2KnowledgeBaseUrl)
						: "",
			asrWhisperModel:
				typeof asrWhisperModel === "string"
					? normalizeAsrWhisperModel(asrWhisperModel)
					: DEFAULT_SETTINGS.asrWhisperModel,
			asrPreferSubtitles:
				typeof asrPreferSubtitles === "boolean"
					? asrPreferSubtitles
					: DEFAULT_SETTINGS.asrPreferSubtitles,
			asrUseGpu:
				typeof asrUseGpu === "boolean"
					? asrUseGpu
					: DEFAULT_SETTINGS.asrUseGpu,
		};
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

interface SettingsGroup {
	type: "group";
	heading: string;
	help: string[];
	items: (Pick<SettingDefinitionBase, "name" | "aliases"> & {
		desc: string;
		render: (row: Setting) => void | (() => void);
	})[];
}

const captionsHelp =
	"Open a note, run Insert YouTube transcript from the command palette and confirm a public YouTube link. No local service is required.";
const serviceHelp =
	"For Bilibili or speech recognition, start Video2Knowledge on this computer, enter its address below and test the connection. Then run Insert video transcript using local service.";
const summaryHelp =
	"DeepSeek summaries send transcript text to DeepSeek and may incur charges. Configure the account in the local service only.";
const checkHelp =
	"Check the service identity and version without starting a task.";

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

	// Hosts before 1.13 render the same controls through display().
	display(): void {
		this.hide();
		const { containerEl } = this;
		containerEl.empty();
		for (const group of this.settingGroups()) {
			new Setting(containerEl).setName(group.heading).setHeading();
			for (const text of group.help) containerEl.createEl("p", { text });
			for (const item of group.items) {
				const row = new Setting(containerEl).setName(item.name);
				if (item.desc) row.setDesc(item.desc);
				item.render(row);
			}
		}
	}

	getSettingDefinitions(): SettingsGroup[] {
		const groups = this.settingGroups();
		for (const { items, help } of groups) {
			const first = items[0];
			first.desc = [first.desc, ...help].join(" ");
		}
		return groups;
	}

	private settingGroups(): SettingsGroup[] {
		const settings = this.plugin.settings;
		const groups: SettingsGroup[] = [
			{
				type: "group",
				heading: "YouTube captions",
				help: [captionsHelp],
				items: [
					{
						name: "Timestamp interval",
						desc: "Lines per timestamp. Use 1 to timestamp every line.",
						render: (row) => {
							row.addText((text) => this.renderInterval(text));
						},
					},
					{
						name: "Language",
						desc: "Preferred transcript language",
						render: (row) => {
							row.addText((text) =>
								text
									.setValue(settings.lang)
									.onChange((value) => {
										settings.lang = value;
										return this.plugin.saveSettings();
									}),
							);
						},
					},
					{
						name: "Country",
						desc: "Preferred transcript country code",
						render: (row) => {
							row.addText((text) =>
								text
									.setValue(settings.country)
									.onChange((value) => {
										settings.country = value;
										return this.plugin.saveSettings();
									}),
							);
						},
					},
					{
						name: "Open transcript in",
						desc: "Where to open the transcript view",
						render: (row) => {
							row.addDropdown((dropdown) =>
								dropdown
									.addOptions({
										"right-sidebar": "Right sidebar",
										"left-sidebar": "Left sidebar",
										tab: "New tab",
										split: "Split (right)",
									})
									.setValue(settings.openLocation)
									.onChange((value) => {
										settings.openLocation =
											value as OpenLocation;
										return this.plugin.saveSettings();
									}),
							);
						},
					},
				],
			},
		];
		if (!Platform.isDesktopApp) return groups;
		// Search can render just one row, or re-create rows in a different order.
		let check: Setting | undefined;
		let checkButton: ButtonComponent | undefined;
		groups.push({
			type: "group",
			heading: "Local service (optional)",
			help: [serviceHelp, summaryHelp],
			items: [
				{
					name: "Local ASR service URL",
					desc: "Loopback URL of the local Video2Knowledge service, for example http://127.0.0.1:8000.",
					aliases: ["Bilibili", "DeepSeek", "Video2Knowledge"],
					render: (row) => {
						row.addText((text) =>
							text
								.setValue(settings.video2KnowledgeBaseUrl)
								.onChange((value) => {
									this.hide();
									checkButton?.setDisabled(false);
									const address = savedServiceAddress(value);
									check?.setDesc(
										address
											? checkHelp
											: connectionAdvice["invalid-url"],
									);
									settings.video2KnowledgeBaseUrl = address;
									return this.plugin.saveSettings();
								}),
						);
					},
				},
				{
					name: "Test local service",
					desc: checkHelp,
					render: (row) => {
						check = row;
						row.addButton((button) => {
							checkButton = button;
							button
								.setButtonText("Test connection")
								.onClick(() =>
									this.checkConnection(row, button),
								);
						});
						return () => {
							if (check !== row) return;
							this.hide();
							check = undefined;
							checkButton = undefined;
						};
					},
				},
				{
					name: "Local ASR model",
					desc: "Whisper model for local transcription. Leave empty to use base.",
					render: (row) => {
						row.addText((text) =>
							text
								.setValue(settings.asrWhisperModel)
								.onChange((value) => {
									settings.asrWhisperModel =
										normalizeAsrWhisperModel(value);
									return this.plugin.saveSettings();
								}),
						);
					},
				},
				{
					name: "Prefer platform subtitles",
					desc: "Use the platform transcript first and transcribe locally only when none is available.",
					render: (row) => {
						row.addToggle((toggle) =>
							toggle
								.setValue(settings.asrPreferSubtitles)
								.onChange((value) => {
									settings.asrPreferSubtitles = value;
									return this.plugin.saveSettings();
								}),
						);
					},
				},
				{
					name: "Use GPU",
					desc: "Use the local NVIDIA GPU for local transcription.",
					render: (row) => {
						row.addToggle((toggle) =>
							toggle
								.setValue(settings.asrUseGpu)
								.onChange((value) => {
									settings.asrUseGpu = value;
									return this.plugin.saveSettings();
								}),
						);
					},
				},
			],
		});
		return groups;
	}

	private renderInterval(text: TextComponent): void {
		const { settings } = this.plugin;
		text.setValue(String(settings.timestampMod));
		text.inputEl.inputMode = "numeric";
		text.inputEl.addEventListener("change", () => {
			const interval = parseTimestampInterval(text.inputEl.value);
			const previous = settings.timestampMod;
			text.setValue(String(interval ?? previous));
			if (interval === null) {
				new Notice(
					"Enter a positive whole number for the timestamp interval.",
				);
				return;
			}
			if (interval === previous) return;
			settings.timestampMod = interval;
			void this.plugin.saveSettings();
		});
	}

	private async checkConnection(
		row: Setting,
		button: ButtonComponent,
	): Promise<void> {
		if (this.stopCheck) return;
		const baseUrl = this.plugin.settings.video2KnowledgeBaseUrl;
		button.setDisabled(true);
		row.setDesc("Checking local service…");
		let stop!: () => void;
		let timer!: number;
		const deadline = new Promise<"timeout" | "cancelled">((resolve) => {
			timer = window.setTimeout(() => resolve("timeout"), 8000);
			stop = () => resolve("cancelled");
		});
		this.stopCheck = stop;
		try {
			const result = await Promise.race([
				checkLocalServiceConnection(
					baseUrl,
					obsidianVideo2KnowledgeTransport,
				),
				deadline,
			]);
			if (this.stopCheck !== stop || result === "cancelled") return;
			const message =
				result === "timeout"
					? "Connection check timed out."
					: formatLocalServiceConnectionResult(result);
			const advice =
				result === "timeout"
					? "Check the service and port, then test again."
					: connectionAdvice[result.kind];
			row.setDesc(message + " " + advice);
			new Notice(message);
		} finally {
			window.clearTimeout(timer);
			if (this.stopCheck === stop) {
				this.stopCheck = undefined;
				button.setDisabled(false);
			}
		}
	}
}
