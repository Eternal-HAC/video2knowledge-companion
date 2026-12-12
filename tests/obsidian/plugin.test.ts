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
import { PromptModal } from "src/obsidian/modals/prompt-modal";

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

describe("YTranscriptPlugin lifecycle", () => {
	it("keeps caption settings available on mobile without desktop surfaces", async () => {
		const desktop = jest.replaceProperty(Platform, "isDesktopApp", false);
		try {
			const { app, plugin } = makePlugin();
			await plugin.onload();
			new YTranscriptSettingTab(app, plugin).display();
			expect(plugin.statusBarItems).toHaveLength(0);
			expect(settings().map((entry) => entry.name)).toEqual([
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
			.mockImplementation(async (resolve) => {
				plugin.onunload();
				resolve("https://youtu.be/dQw4w9WgXcQ");
			});
		try {
			const open = jest.spyOn(plugin, "openView").mockResolvedValue();
			const command = plugin.commands.find(
				(entry) => entry.id === "transcript-from-prompt",
			)!;
			await (command.callback as () => Promise<void>)();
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
			"Timestamp interval",
			"Language",
			"Country",
			"Open transcript in",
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
