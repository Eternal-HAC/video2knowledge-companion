jest.mock("obsidian", () => {
	class MockNotice {
		static messages: string[] = [];
		message: string;
		hide = jest.fn();
		constructor(message: string) {
			this.message = message;
			MockNotice.messages.push(message);
		}
	}

	class MockControl<T> {
		value: unknown;
		inputEl = {
			value: "",
			addEventListener: (event: string, callback: () => unknown) => {
				if (event === "change") this.commit = callback;
			},
		};
		commit?: () => unknown;
		disabled: boolean[] = [];
		onChangeHandler?: (value: T) => unknown;
		onClickHandler?: () => unknown;
		setValue(value: unknown) {
			this.value = value;
			this.inputEl.value = String(value);
			return this;
		}
		setButtonText(value: string) {
			this.value = value;
			return this;
		}
		addOptions(value: unknown) {
			this.value = value;
			return this;
		}
		onChange(handler: (value: T) => unknown) {
			this.onChangeHandler = handler;
			return this;
		}
		onClick(handler: () => unknown) {
			this.onClickHandler = handler;
			return this;
		}
		setDisabled(value: boolean) {
			this.disabled.push(value);
			return this;
		}
	}

	class MockSetting {
		static instances: MockSetting[] = [];
		name = "";
		description = "";
		text?: MockControl<string>;
		dropdown?: MockControl<string>;
		toggle?: MockControl<boolean>;
		button?: MockControl<void>;
		constructor(_container: unknown) {
			MockSetting.instances.push(this);
		}
		setName(value: string) {
			this.name = value;
			return this;
		}
		setHeading() {
			return this;
		}
		setDesc(value: string) {
			this.description = value;
			return this;
		}
		addText(callback: (control: MockControl<string>) => void) {
			this.text = new MockControl<string>();
			const control = this.text;
			control.commit = () =>
				control.onChangeHandler?.(control.inputEl.value);
			callback(this.text);
			return this;
		}
		addDropdown(callback: (control: MockControl<string>) => void) {
			this.dropdown = new MockControl<string>();
			callback(this.dropdown);
			return this;
		}
		addToggle(callback: (control: MockControl<boolean>) => void) {
			this.toggle = new MockControl<boolean>();
			callback(this.toggle);
			return this;
		}
		addButton(callback: (control: MockControl<void>) => void) {
			this.button = new MockControl<void>();
			callback(this.button);
			return this;
		}
	}

	class MockPlugin {
		app: unknown;
		commands: Array<Record<string, unknown>> = [];
		views: Array<{ type: string; factory: unknown }> = [];
		settingTabs: unknown[] = [];
		statusBarItems: Array<{
			text: string;
			style: { display: string };
			attributes: Record<string, string>;
			setText: (value: string) => void;
			setAttribute: (name: string, value: string) => void;
		}> = [];
		mockData: unknown = null;
		savedData: unknown = null;
		constructor(app: unknown) {
			this.app = app;
		}
		addCommand(command: Record<string, unknown>) {
			this.commands.push(command);
			return command;
		}
		registerView(type: string, factory: unknown) {
			this.views.push({ type, factory });
		}
		addSettingTab(tab: unknown) {
			this.settingTabs.push(tab);
		}
		addStatusBarItem() {
			const item = {
				text: "",
				style: { display: "" },
				setCssStyles(styles: { display: string }) {
					Object.assign(this.style, styles);
				},
				attributes: {} as Record<string, string>,
				setText(value: string) {
					this.text = value;
				},
				setAttribute(name: string, value: string) {
					this.attributes[name] = value;
				},
			};
			this.statusBarItems.push(item);
			return item;
		}
		async loadData() {
			return this.mockData;
		}
		async saveData(data: unknown) {
			this.savedData = data;
		}
	}

	class MockPluginSettingTab {
		app: unknown;
		plugin: unknown;
		containerEl = {
			empty: jest.fn(),
			createEl: jest.fn(),
		};
		constructor(app: unknown, plugin: unknown) {
			this.app = app;
			this.plugin = plugin;
		}
	}

	return {
		App: class MockApp {},
		Editor: class MockEditor {},
		Notice: MockNotice,
		Plugin: MockPlugin,
		PluginSettingTab: MockPluginSettingTab,
		Setting: MockSetting,
		WorkspaceLeaf: class MockWorkspaceLeaf {},
		Modal: class MockModal {},
		ItemView: class MockItemView {},
		Platform: { isDesktopApp: true },
		ButtonComponent: MockControl,
		TextComponent: MockControl,
		Menu: class MockMenu {},
		setIcon: jest.fn(),
		requestUrl: jest.fn(),
	};
});

import {
	Notice,
	Platform,
	requestUrl,
	Setting,
	type App,
	type WorkspaceLeaf,
} from "obsidian";

import YTranscriptPlugin, {
	DEFAULT_SETTINGS,
	YTranscriptSettingTab,
} from "src/obsidian/plugin";
import { InsertTranscriptCommand } from "src/obsidian/commands/insert-transcript";
import { InsertAsrTranscriptCommand } from "src/obsidian/commands/insert-asr-transcript";
import { InsertDeepSeekSummaryCommand } from "src/obsidian/commands/insert-deepseek-summary";
import { PromptModal } from "src/obsidian/modals/prompt-modal";
import { TranscriptView } from "src/obsidian/views/transcript-view";

interface MockControl<T> {
	value: unknown;
	inputEl: { value: string };
	commit?: () => unknown;
	disabled: boolean[];
	onChangeHandler?: (value: T) => unknown;
	onClickHandler?: () => unknown;
}

interface MockSettingRecord {
	name: string;
	description: string;
	text?: MockControl<string>;
	dropdown?: MockControl<string>;
	toggle?: MockControl<boolean>;
	button?: MockControl<void>;
}

interface MockPluginState {
	commands: Array<Record<string, unknown>>;
	views: Array<{ type: string; factory: unknown }>;
	settingTabs: unknown[];
	statusBarItems: Array<{
		text: string;
		style: { display: string };
		attributes: Record<string, string>;
	}>;
	mockData: unknown;
	savedData: unknown;
}

const notices = () => (Notice as unknown as { messages: string[] }).messages;
const settings = () =>
	(Setting as unknown as { instances: MockSettingRecord[] }).instances;

function makeWorkspace() {
	const leaf = {
		setViewState: jest.fn(async () => {}),
		setEphemeralState: jest.fn(),
	} as unknown as WorkspaceLeaf;
	return {
		leaf,
		workspace: {
			leftSplit: {},
			rightSplit: {},
			getLeavesOfType: jest.fn((): WorkspaceLeaf[] => []),
			getLeftLeaf: jest.fn(() => leaf),
			getRightLeaf: jest.fn(() => leaf),
			getLeaf: jest.fn(() => leaf),
			revealLeaf: jest.fn(),
			detachLeavesOfType: jest.fn(),
			getActiveFile: jest.fn(),
		},
	};
}

function makePlugin() {
	const { workspace, leaf } = makeWorkspace();
	const app = {
		workspace,
		metadataCache: { getFileCache: jest.fn() },
	} as unknown as App;
	const plugin = new YTranscriptPlugin(
		app,
		{} as never,
	) as YTranscriptPlugin & MockPluginState;
	return { app, plugin, workspace, leaf };
}

beforeEach(() => {
	notices().length = 0;
	settings().length = 0;
	jest.mocked(requestUrl).mockReset();
});

describe("restored transcript sidebars", () => {
	const url = "https://youtu.be/dQw4w9WgXcQ";
	const transcript = { title: "Sample", lines: [] };

	async function setup() {
		const { plugin, workspace, leaf } = makePlugin();
		await plugin.onload();
		jest.spyOn(plugin, "getTranscript").mockResolvedValue(transcript);
		const panel = {
			getRoot: jest.fn(() => workspace.rightSplit),
			getViewState: jest.fn(() => ({
				type: "transcript-view",
				pinned: false,
			})),
			view: new TranscriptView(leaf, plugin),
			setViewState: jest.fn(),
			setEphemeralState: jest.fn(),
		};
		workspace.getLeavesOfType.mockReturnValue([
			panel as unknown as WorkspaceLeaf,
		]);
		return { plugin, workspace, leaf, panel };
	}

	it.each(["left-sidebar", "right-sidebar"] as const)(
		"fills the empty %s without creating or resetting a tab",
		async (location) => {
			const { plugin, workspace, panel } = await setup();
			plugin.settings.openLocation = location;
			if (location === "left-sidebar")
				panel.getRoot.mockReturnValue(workspace.leftSplit);
			await plugin.openView(url);
			expect(workspace.getLeavesOfType).toHaveBeenCalledWith(
				"transcript-view",
			);
			expect(workspace.revealLeaf).toHaveBeenCalledWith(panel);
			expect(panel.setEphemeralState).toHaveBeenCalledWith({
				url,
				transcript,
			});
			expect(panel.setViewState).not.toHaveBeenCalled();
			expect(workspace.getRightLeaf).not.toHaveBeenCalled();
			expect(workspace.getLeftLeaf).not.toHaveBeenCalled();
		},
	);

	it.each(["pinned", "other side", "populated", "tab", "split"] as const)(
		"leaves the existing panel alone for %s",
		async (reason) => {
			const { plugin, workspace, panel, leaf } = await setup();
			if (reason === "pinned")
				panel.getViewState.mockReturnValue({
					type: "transcript-view",
					pinned: true,
				});
			if (reason === "other side")
				panel.getRoot.mockReturnValue(workspace.leftSplit);
			if (reason === "populated") panel.view.videoTitle = "Keep me";
			if (reason === "tab" || reason === "split")
				plugin.settings.openLocation = reason;
			await plugin.openView(url);
			expect(panel.setEphemeralState).not.toHaveBeenCalled();
			expect(leaf.setEphemeralState).toHaveBeenCalledWith({
				url,
				transcript,
			});
			expect(workspace.revealLeaf).toHaveBeenCalledWith(leaf);
		},
	);

	it("waits for a deferred sidebar and checks its content after reveal", async () => {
		const { plugin, workspace, panel } = await setup();
		const view = panel.view;
		Object.assign(panel, { isDeferred: true, view: {} });
		workspace.revealLeaf.mockImplementationOnce(() => {
			Object.assign(panel, { isDeferred: false, view });
		});
		await plugin.openView(url);
		expect(panel.setEphemeralState).toHaveBeenCalledWith({
			url,
			transcript,
		});
	});

	it("does not replace a transcript that appeared during reveal", async () => {
		const { plugin, workspace, panel, leaf } = await setup();
		workspace.revealLeaf.mockImplementationOnce(() => {
			panel.view.videoTitle = "Loaded elsewhere";
		});
		await plugin.openView(url);
		expect(panel.setEphemeralState).not.toHaveBeenCalled();
		expect(leaf.setEphemeralState).toHaveBeenCalledWith({
			url,
			transcript,
		});
	});

	it("does not give concurrent requests the same empty panel", async () => {
		const { plugin, panel, leaf } = await setup();
		await Promise.all([plugin.openView(url), plugin.openView(url)]);
		expect(panel.setEphemeralState).toHaveBeenCalledTimes(1);
		expect(leaf.setEphemeralState).toHaveBeenCalledTimes(1);
	});

	it("releases an empty panel after a failed reveal", async () => {
		const { plugin, panel, workspace } = await setup();
		workspace.revealLeaf.mockRejectedValueOnce(new Error("Interrupted"));
		await plugin.openView(url);
		expect(panel.setEphemeralState).not.toHaveBeenCalled();
		await plugin.openView(url);
		expect(panel.setEphemeralState).toHaveBeenCalledWith({
			url,
			transcript,
		});
	});

	it("does not fill a restored panel after unloading during reveal", async () => {
		const { plugin, panel, workspace, leaf } = await setup();
		workspace.revealLeaf.mockImplementationOnce(() => plugin.onunload());
		await plugin.openView(url);
		expect(panel.setEphemeralState).not.toHaveBeenCalled();
		expect(leaf.setEphemeralState).not.toHaveBeenCalled();
	});
});

describe("YTranscriptPlugin lifecycle", () => {
	it("whitelists persisted settings and fails closed on a malformed address", async () => {
		const { plugin } = makePlugin();
		plugin.mockData = {
			timestampMod: "2",
			lang: {},
			country: 9,
			asrWhisperModel: null,
			asrUseGpu: "false",
			asrPreferSubtitles: 0,
			openLocation: "elsewhere",
			video2KnowledgeBaseUrl: [],
			unknownField: "untrusted",
		};
		await plugin.loadSettings();
		await plugin.saveSettings();
		expect(plugin.savedData).toEqual({
			...DEFAULT_SETTINGS,
			timestampMod: 2,
			video2KnowledgeBaseUrl: "",
		});
	});

	it("handles a synchronous prompt opening failure without starting a request", async () => {
		const { plugin } = makePlugin();
		await plugin.onload();
		const prompt = jest
			.spyOn(PromptModal.prototype, "openAndGetValue")
			.mockImplementation(() => {
				throw new Error("sensitive");
			});
		try {
			const command = plugin.commands.find(
				(entry) => entry.id === "transcript-from-prompt",
			)!;
			expect((command.callback as () => void)()).toBeUndefined();
			await new Promise<void>((resolve) => setImmediate(resolve));
			expect(notices()).toEqual(["Could not open the transcript panel."]);
			expect(requestUrl).not.toHaveBeenCalled();
		} finally {
			prompt.mockRestore();
		}
	});
	it("prevents duplicate local submissions across commands and releases the note on failure", async () => {
		const { plugin } = makePlugin();
		await plugin.onload();
		const callback = (id: string) =>
			plugin.commands.find((entry) => entry.id === id)!
				.editorCallback as (
				editor: unknown,
				ctx: unknown,
			) => Promise<void>;
		const asr = callback("insert-youtube-transcript-local-asr");
		const local = callback("insert-video-transcript-local");
		const summary = callback("insert-youtube-deepseek-summary");
		let finish!: () => void;
		const submit = jest
			.spyOn(InsertDeepSeekSummaryCommand.prototype, "execute")
			.mockResolvedValue()
			.mockImplementationOnce(
				() =>
					new Promise<void>((resolve) => {
						finish = resolve;
					}),
			);
		const transcribe = jest
			.spyOn(InsertAsrTranscriptCommand.prototype, "execute")
			.mockResolvedValue();
		try {
			const editor = {};
			const ctx = { file: { path: "one.md" }, editor };
			const first = summary(editor, ctx);
			await Promise.all([
				asr(editor, ctx),
				local(editor, ctx),
				summary(editor, ctx),
			]);
			expect(submit).toHaveBeenCalledTimes(1);
			expect(transcribe).not.toHaveBeenCalled();
			expect(notices()).toHaveLength(3);
			expect(notices()[0]).toContain("already running");
			await local(editor, { file: { path: "two.md" }, editor });
			expect(transcribe).toHaveBeenCalledTimes(1);
			const current = submit.mock.calls[0][2]!;
			expect(current()).toBe(ctx.file);
			ctx.editor = {};
			expect(current()).toBeNull();
			finish();
			await first;
			transcribe.mockRejectedValueOnce(new Error("test"));
			await expect(asr(ctx.editor, ctx)).rejects.toThrow("test");
			await local(ctx.editor, ctx);
			expect(transcribe).toHaveBeenCalledTimes(3);
		} finally {
			finish?.();
			submit.mockRestore();
			transcribe.mockRestore();
		}
	});
	it("keeps caption settings available on mobile without desktop surfaces", async () => {
		const desktop = jest.replaceProperty(Platform, "isDesktopApp", false);
		try {
			const { app, plugin } = makePlugin();
			await plugin.onload();
			new YTranscriptSettingTab(app, plugin).display();
			expect(plugin.statusBarItems).toHaveLength(0);
			expect(settings().map((entry) => entry.name)).toEqual([
				"YouTube captions",
				"Timestamp interval",
				"Language",
				"Country",
				"Open transcript in",
			]);
			expect(plugin.commands.map((entry) => entry.id)).toContain(
				"insert-youtube-transcript",
			);
			expect(requestUrl).not.toHaveBeenCalled();
		} finally {
			desktop.restore();
		}
	});

	it("registers the stable views, commands, and settings tab", async () => {
		const { plugin } = makePlugin();
		await plugin.onload();
		expect(plugin.views.map((entry) => entry.type)).toEqual([
			"transcript-view",
		]);
		expect(plugin.commands.map((entry) => entry.id)).toEqual([
			"transcript-from-text",
			"transcript-from-prompt",
			"insert-youtube-transcript",
			"insert-youtube-transcript-local-asr",
			"insert-video-transcript-local",
			"insert-youtube-deepseek-summary",
		]);
		expect(plugin.settingTabs).toHaveLength(1);
		expect(plugin.settingTabs[0]).toBeInstanceOf(YTranscriptSettingTab);
		expect(plugin.statusBarItems).toHaveLength(1);
		expect(plugin.statusBarItems[0]).toMatchObject({
			text: "",
			style: { display: "none" },
			attributes: { role: "status", "aria-live": "polite" },
		});
	});

	it("merges stored settings with defaults and persists the result", async () => {
		const { plugin } = makePlugin();
		plugin.mockData = { timestampMod: 3, asrUseGpu: true };
		await plugin.loadSettings();
		expect(plugin.settings).toEqual({
			...DEFAULT_SETTINGS,
			timestampMod: 3,
			asrUseGpu: true,
		});
		await plugin.saveSettings();
		expect(plugin.savedData).toEqual(plugin.settings);
	});

	it.each([0, -1, 2.5, "12x", "1e2", null, {}, [4], true, 2 ** 53])(
		"recovers safely from invalid persisted timestamp interval %j",
		async (timestampMod) => {
			const { plugin } = makePlugin();
			plugin.mockData = { timestampMod, lang: "zh" };
			await plugin.loadSettings();
			expect(plugin.settings.timestampMod).toBe(
				DEFAULT_SETTINGS.timestampMod,
			);
			expect(plugin.settings.lang).toBe("zh");
			expect(plugin.savedData).toBeNull();
		},
	);

	it("restores a legacy decimal string as a numeric interval", async () => {
		const { plugin } = makePlugin();
		plugin.mockData = { timestampMod: "17" };
		await plugin.loadSettings();
		expect(plugin.settings.timestampMod).toBe(17);
	});

	it("persists rapid interval edits in order even when the first write is slow", async () => {
		const { plugin } = makePlugin();
		await plugin.loadSettings();
		let complete!: () => void;
		const slow = new Promise<void>((resolve) => {
			complete = resolve;
		});
		let stored = 0;
		jest.spyOn(plugin, "saveData").mockImplementation(async (data) => {
			const interval = data.timestampMod;
			if (interval === 2) await slow;
			stored = interval;
		});
		plugin.settings.timestampMod = 2;
		const first = plugin.saveSettings();
		await Promise.resolve();
		plugin.settings.timestampMod = 3;
		const second = plugin.saveSettings();
		complete();
		await Promise.all([first, second]);
		expect(stored).toBe(3);
	});

	it("reports a failed save without details and allows the next edit to persist", async () => {
		const { plugin } = makePlugin();
		await plugin.loadSettings();
		jest.spyOn(plugin, "saveData").mockRejectedValueOnce(
			new Error("private file path"),
		);
		await plugin.saveSettings();
		expect(notices()).toEqual(["Could not save Video2Knowledge settings."]);
		plugin.settings.timestampMod = 9;
		await plugin.saveSettings();
		expect(plugin.savedData).toMatchObject({ timestampMod: 9 });
	});

	it("leaves open panels to Obsidian when unloaded", async () => {
		const { plugin, workspace } = makePlugin();
		await plugin.onload();
		plugin.onunload();
		expect(workspace.detachLeavesOfType).not.toHaveBeenCalled();
	});

	it("ignores a pending panel fetch after unloading and reloading", async () => {
		const { plugin, workspace } = makePlugin();
		await plugin.onload();
		const fetch = jest.spyOn(plugin, "getTranscript").mockResolvedValue({
			title: "Old request",
			lines: [],
		});
		const pending = plugin.openView(
			"https://www.youtube.com/watch?v=dQw4w9WgXcQ",
		);
		expect(fetch).toHaveBeenCalledTimes(1);
		plugin.onunload();
		await plugin.onload();
		await pending;
		expect(workspace.getRightLeaf).not.toHaveBeenCalled();
		await plugin.openView("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
		expect(workspace.revealLeaf).toHaveBeenCalledTimes(1);
	});

	it("discards panel data if the plugin unloads while Obsidian reveals a deferred leaf", async () => {
		const { plugin, workspace, leaf } = makePlugin();
		await plugin.onload();
		jest.spyOn(plugin, "getTranscript").mockResolvedValue({
			title: "Example",
			lines: [],
		});
		workspace.revealLeaf.mockImplementationOnce(async () => {
			await Promise.resolve();
			plugin.onunload();
		});
		await plugin.openView("https://youtu.be/dQw4w9WgXcQ");
		expect(workspace.revealLeaf).toHaveBeenCalledWith(leaf);
		expect(leaf.setEphemeralState).not.toHaveBeenCalled();
	});

	it("ignores a URL submitted from the previous plugin session", async () => {
		const { plugin } = makePlugin();
		await plugin.onload();
		const prompt = jest
			.spyOn(PromptModal.prototype, "openAndGetValue")
			.mockImplementation((resolve) => {
				plugin.onunload();
				resolve("https://youtu.be/dQw4w9WgXcQ");
			});
		try {
			const open = jest.spyOn(plugin, "openView").mockResolvedValue();
			const command = plugin.commands.find(
				(entry) => entry.id === "transcript-from-prompt",
			)!;
			expect((command.callback as () => void)()).toBeUndefined();
			await new Promise<void>((resolve) => setImmediate(resolve));
			expect(prompt).toHaveBeenCalledTimes(1);
			expect(open).not.toHaveBeenCalled();
		} finally {
			prompt.mockRestore();
		}
	});

	it("invalidates the target of a running command across reloads", async () => {
		const { plugin } = makePlugin();
		await plugin.onload();
		const execute = jest
			.spyOn(InsertTranscriptCommand.prototype, "execute")
			.mockResolvedValue();
		try {
			const command = plugin.commands.find(
				(entry) => entry.id === "insert-youtube-transcript",
			)!;
			const file = { path: "Sample.md" };
			const run = command.editorCallback as (
				editor: unknown,
				ctx: unknown,
			) => Promise<void>;
			await run({}, { file });
			const getTarget = execute.mock.calls[0][2]!;
			expect(getTarget()).toBe(file);
			plugin.onunload();
			await plugin.onload();
			expect(getTarget()).toBeNull();
		} finally {
			execute.mockRestore();
		}
	});
});

describe("YTranscriptSettingTab", () => {
	it.each([true, false])(
		"indexes settings without requests or DOM work on desktop=%s",
		async (desktop) => {
			const platform = jest.replaceProperty(
				Platform,
				"isDesktopApp",
				desktop,
			);
			try {
				const { app, plugin } = makePlugin();
				await plugin.loadSettings();
				const tab = new YTranscriptSettingTab(app, plugin);
				const groups = tab.getSettingDefinitions();
				expect(groups.map((group) => group.heading)).toEqual(
					desktop
						? ["YouTube captions", "Local service (optional)"]
						: ["YouTube captions"],
				);
				expect(settings()).toHaveLength(0);
				const names = groups.flatMap((group) =>
					group.items.map((item) => item.name),
				);
				tab.display();
				expect(names).toEqual(
					settings()
						.map((row) => row.name)
						.filter(
							(name) =>
								!groups.some((group) => group.heading === name),
						),
				);
				expect(requestUrl).not.toHaveBeenCalled();
			} finally {
				platform.restore();
			}
		},
	);
	it("renders a searchable connection row independently, cancels it on disposal and reuses saved address", async () => {
		const { app, plugin } = makePlugin();
		await plugin.loadSettings();
		const tab = new YTranscriptSettingTab(app, plugin);
		plugin.settings.video2KnowledgeBaseUrl = "http://localhost:8038";
		const local = tab.getSettingDefinitions()[1];
		const row = new Setting(tab.containerEl);
		const dispose = local.items
			.find((item) => item.name === "Test local service")!
			.render(row);
		jest.mocked(requestUrl).mockImplementationOnce(
			() => new Promise(() => {}) as never,
		);
		const run = settings()[0].button!.onClickHandler!();
		expect(requestUrl).toHaveBeenCalledWith(
			expect.objectContaining({
				url: "http://localhost:8038/api/health",
			}),
		);
		dispose?.();
		await run;
		expect(notices()).toEqual([]);
	});

	it("guides setup without requests and keeps a useful failure inline", async () => {
		const { app, plugin } = makePlugin();
		await plugin.loadSettings();
		const tab = new YTranscriptSettingTab(app, plugin);
		tab.display();
		expect(tab.containerEl.createEl).toHaveBeenCalledWith(
			"p",
			expect.objectContaining({
				text: expect.stringContaining("Insert YouTube transcript"),
			}),
		);
		expect(requestUrl).not.toHaveBeenCalled();
		const test = settings().find((e) => e.name === "Test local service")!;
		jest.mocked(requestUrl).mockRejectedValueOnce(new Error("secret"));
		await test.button!.onClickHandler!();
		expect(test.description).toContain("Start");
		expect(test.description).not.toContain("secret");
		await settings().find((e) => e.name === "Local ASR service URL")!.text!
			.onChangeHandler!("http://127.0.0.1:8123");
		expect(test.description).not.toContain("Cannot reach");
	});

	it("expires a stalled health check and ignores its late success", async () => {
		jest.useFakeTimers();
		try {
			const { app, plugin } = makePlugin();
			await plugin.loadSettings();
			const tab = new YTranscriptSettingTab(app, plugin);
			tab.display();
			const test = settings().find(
				(e) => e.name === "Test local service",
			)!;
			let resolve!: () => void;
			jest.mocked(requestUrl).mockImplementationOnce(
				() =>
					new Promise((res) => {
						resolve = () =>
							res({
								status: 200,
								text: JSON.stringify({
									status: "ok",
									service: "VideoToNo",
									version: "1.4.2",
								}),
							} as never);
					}) as never,
			);
			const run = test.button!.onClickHandler!();
			expect(test.description).toContain("Checking");
			await jest.advanceTimersByTimeAsync(8000);
			await run;
			expect(test.description).toContain("timed out");
			expect(test.button!.disabled).toEqual([true, false]);
			resolve();
			await jest.advanceTimersByTimeAsync(1);
			expect(test.description).toContain("timed out");
			expect(jest.getTimerCount()).toBe(0);
		} finally {
			jest.useRealTimers();
		}
	});

	it.each(["edit", "hide", "unload"])(
		"drops stale diagnostics on %s",
		async (action) => {
			const { plugin } = makePlugin();
			await plugin.onload();
			const tab = plugin.settingTabs[0] as YTranscriptSettingTab;
			tab.display();
			const test = settings().find(
				(e) => e.name === "Test local service",
			)!;
			jest.mocked(requestUrl).mockResolvedValue({
				status: 503,
				text: "private",
			} as never);
			const run = test.button!.onClickHandler!();
			if (action === "edit")
				await settings().find(
					(e) => e.name === "Local ASR service URL",
				)!.text!.onChangeHandler!("http://localhost:8020");
			else if (action === "hide") tab.hide();
			else plugin.onunload();
			await run;
			expect(test.description).not.toContain("503");
			expect(notices()).toEqual([]);
		},
	);
	it("saves only committed positive integers and restores the last valid value", async () => {
		const { app, plugin } = makePlugin();
		await plugin.loadSettings();
		const save = jest.spyOn(plugin, "saveSettings");
		new YTranscriptSettingTab(app, plugin).display();
		const interval = settings().find(
			(entry) => entry.name === "Timestamp interval",
		)!.text!;
		interval.inputEl.value = "12";
		await interval.commit!();
		expect(plugin.settings.timestampMod).toBe(12);
		for (const invalid of [
			"",
			" ",
			"0",
			"-2",
			"5x",
			"1e3",
			"1.5",
			"9007199254740992",
		]) {
			interval.inputEl.value = invalid;
			await interval.commit!();
			expect(plugin.settings.timestampMod).toBe(12);
			expect(interval.inputEl.value).toBe("12");
		}
		expect(save).toHaveBeenCalledTimes(1);
		const reloaded = makePlugin().plugin;
		reloaded.mockData = plugin.savedData;
		await reloaded.loadSettings();
		expect(reloaded.settings.timestampMod).toBe(12);
	});

	it("renders all settings and performs a bounded connection check", async () => {
		const { app, plugin } = makePlugin();
		plugin.settings = { ...DEFAULT_SETTINGS };
		jest.mocked(requestUrl).mockResolvedValue({
			status: 200,
			text: JSON.stringify({
				status: "ok",
				service: "VideoToNo",
				version: "1.4.2",
			}),
		} as never);
		const tab = new YTranscriptSettingTab(app, plugin);
		tab.display();
		expect(settings().map((setting) => setting.name)).toEqual([
			"YouTube captions",
			"Timestamp interval",
			"Language",
			"Country",
			"Open transcript in",
			"Local service (optional)",
			"Local ASR service URL",
			"Test local service",
			"Local ASR model",
			"Prefer platform subtitles",
			"Use GPU",
		]);

		const connection = settings().find(
			(setting) => setting.name === "Test local service",
		)?.button;
		await connection?.onClickHandler?.();
		expect(connection?.disabled).toEqual([true, false]);
		expect(requestUrl).toHaveBeenCalledWith({
			url: "http://127.0.0.1:8000/api/health",
			method: "GET",
			headers: undefined,
			body: undefined,
			throw: false,
		});
		expect(notices()).toContain("Connected to Video2Knowledge 1.4.2.");
		expect(
			settings().find((s) => s.name === "Test local service")
				?.description,
		).toContain("1.4.2");
	});

	it("never saves invalid addresses or a credential pasted into the service field", async () => {
		const { app, plugin } = makePlugin();
		await plugin.loadSettings();
		new YTranscriptSettingTab(app, plugin).display();
		const address = settings().find(
			(s) => s.name === "Local ASR service URL",
		)!.text!;
		const test = settings().find((s) => s.name === "Test local service")!;
		await address.onChangeHandler!(
			"http://name:fake-secret@127.0.0.1:8888",
		);
		expect(JSON.stringify(plugin.savedData)).not.toContain("fake-secret");
		await test.button!.onClickHandler!();
		expect(requestUrl).not.toHaveBeenCalled();
		expect(test.description).toContain("invalid");
		await address.onChangeHandler!("http://127.0.0.1:8010");
		expect(plugin.settings.video2KnowledgeBaseUrl).toBe(
			"http://127.0.0.1:8010",
		);
	});

	it("normalizes edited values and saves each setting change", async () => {
		const { app, plugin } = makePlugin();
		plugin.settings = { ...DEFAULT_SETTINGS };
		const save = jest.spyOn(plugin, "saveSettings").mockResolvedValue();
		const tab = new YTranscriptSettingTab(app, plugin);
		tab.display();

		const interval = settings().find(
			(entry) => entry.name === "Timestamp interval",
		)!.text!;
		interval.inputEl.value = "7";
		await interval.commit!();
		await settings()
			.find((entry) => entry.name === "Language")
			?.text?.onChangeHandler?.("zh");
		await settings()
			.find((entry) => entry.name === "Country")
			?.text?.onChangeHandler?.("CN");
		await settings()
			.find((entry) => entry.name === "Open transcript in")
			?.dropdown?.onChangeHandler?.("split");
		await settings()
			.find((entry) => entry.name === "Local ASR service URL")
			?.text?.onChangeHandler?.("http://localhost:8000");
		await settings()
			.find((entry) => entry.name === "Local ASR model")
			?.text?.onChangeHandler?.("  ");
		await settings()
			.find((entry) => entry.name === "Prefer platform subtitles")
			?.toggle?.onChangeHandler?.(false);
		await settings()
			.find((entry) => entry.name === "Use GPU")
			?.toggle?.onChangeHandler?.(true);

		expect(plugin.settings).toMatchObject({
			timestampMod: 7,
			lang: "zh",
			country: "CN",
			openLocation: "split",
			video2KnowledgeBaseUrl: "http://localhost:8000",
			asrWhisperModel: "base",
			asrPreferSubtitles: false,
			asrUseGpu: true,
		});
		expect(save).toHaveBeenCalledTimes(8);
	});
});
