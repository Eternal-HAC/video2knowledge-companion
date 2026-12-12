import {
	App,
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
import {
	checkLocalServiceConnection,
	formatLocalServiceConnectionResult,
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

export default class YTranscriptPlugin extends Plugin {
	settings!: YTranscriptSettings;
	private generation = 0;
	private pendingSave = Promise.resolve();
	private insertTranscriptCommand!: InsertTranscriptCommand;
	private insertAsrTranscriptCommand!: InsertAsrTranscriptCommand;
	private insertLocalTranscriptCommand!: InsertAsrTranscriptCommand;
	private insertDeepSeekSummaryCommand!: InsertDeepSeekSummaryCommand;

	private createTaskProgressFactory() {
		if (!Platform.isDesktopApp) return;
		const statusBarItem = this.addStatusBarItem();
		statusBarItem.setAttribute("role", "status");
		statusBarItem.setAttribute("aria-live", "polite");
		statusBarItem.style.display = "none";
		return createTrackedLocalTaskProgressFactory(
			new LocalTaskStatusTracker({
				setMessage: (message) => statusBarItem.setText(message),
				setVisible: (visible) => {
					statusBarItem.style.display = visible ? "" : "none";
				},
			}),
		);
	}

	async onload() {
		const generation = this.generation;
		const currentFile = (ctx: { file: TFile | null }) =>
			this.generation === generation ? ctx.file : null;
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
					() => currentFile(ctx),
				);
			},
		});

		this.addCommand({
			id: "insert-youtube-transcript-local-asr",
			name: "Insert YouTube transcript using local ASR",
			editorCallback: async (editor, ctx) => {
				await this.insertAsrTranscriptCommand.execute(
					editor,
					ctx.file,
					() => currentFile(ctx),
				);
			},
		});

		this.addCommand({
			id: "insert-video-transcript-local",
			name: "Insert video transcript using local service",
			editorCallback: async (editor, ctx) => {
				await this.insertLocalTranscriptCommand.execute(
					editor,
					ctx.file,
					() => currentFile(ctx),
				);
			},
		});

		this.addCommand({
			id: "insert-youtube-deepseek-summary",
			name: "Insert DeepSeek summary using local service",
			editorCallback: async (editor, ctx) => {
				await this.insertDeepSeekSummaryCommand.execute(
					editor,
					ctx.file,
					() => currentFile(ctx),
				);
			},
		});

		this.addSettingTab(new YTranscriptSettingTab(this.app, this));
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
		try {
			const transcript = await this.getTranscript(url);
			if (generation !== this.generation) return;
			const leaf = this.getOpenLeaf();
			await leaf.setViewState({ type: TRANSCRIPT_TYPE_VIEW });
			if (generation !== this.generation) return;
			await this.app.workspace.revealLeaf(leaf);
			if (generation !== this.generation) return;
			leaf.setEphemeralState({ url, transcript });
		} catch (err) {
			if (generation !== this.generation) return;
			const message =
				err instanceof Error ? err.message : "Unknown error";
			new Notice(`Failed to fetch transcript: ${message}`);
		} finally {
			notice.hide();
		}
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

	constructor(app: App, plugin: YTranscriptPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();
		containerEl.createEl("h2", {
			text: "Video2Knowledge Companion settings",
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
			.setName("Local ASR service URL")
			.setDesc(
				"Loopback URL of the local Video2Knowledge service, for example http://127.0.0.1:8000.",
			)
			.addText((text) =>
				text
					.setValue(this.plugin.settings.video2KnowledgeBaseUrl)
					.onChange(async (value) => {
						this.plugin.settings.video2KnowledgeBaseUrl = value;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName("Test local service")
			.setDesc(
				"Check the loopback service identity and version without starting a transcription task.",
			)
			.addButton((button) =>
				button.setButtonText("Test connection").onClick(async () => {
					button.setDisabled(true);
					try {
						const result = await checkLocalServiceConnection(
							this.plugin.settings.video2KnowledgeBaseUrl,
							obsidianVideo2KnowledgeTransport,
						);
						new Notice(formatLocalServiceConnectionResult(result));
					} finally {
						button.setDisabled(false);
					}
				}),
			);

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
