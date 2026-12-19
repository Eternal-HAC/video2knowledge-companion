import { Notice, requestUrl, type WorkspaceLeaf } from "obsidian";

import type YTranscriptPlugin from "src/obsidian/plugin";
import { TranscriptView } from "src/obsidian/views/transcript-view";

let mockContextCopy: (() => void) | undefined;

jest.mock("obsidian", () => ({
	...jest.requireActual("obsidian"),
	Notice: jest.fn(),
	requestUrl: jest.fn(),
	Menu: class {
		addItem(configure: (item: this) => void) {
			configure(this);
		}
		setTitle() {
			return this;
		}
		onClick(handler: () => void) {
			mockContextCopy = handler;
		}
		showAtPosition() {}
	},
}));

jest.mock("src/obsidian/highlight", () => ({ highlightText: jest.fn() }));

class ViewElement {
	value = "";
	textContent = "";
	hidden = false;
	disabled = false;
	draggable = false;
	scrollTop = 0;
	focus = jest.fn();
	scrollIntoView = jest.fn();
	children: ViewElement[] = [];
	handlers: Record<string, (event: unknown) => unknown> = {};
	constructor(
		readonly tag = "div",
		readonly cls = "",
		readonly attr: Record<string, string> = {},
	) {}
	get href() {
		return this.attr.href;
	}
	get outerHTML() {
		const href = this.href ? ` href="${this.href}"` : "";
		return `<${this.tag}${href}>${this.textContent}</${this.tag}>`;
	}
	createDiv(options: Parameters<ViewElement["createEl"]>[1]) {
		return this.createEl("div", options);
	}
	createSpan(options: Parameters<ViewElement["createEl"]>[1]) {
		return this.createEl("span", options);
	}
	createEl(
		tag: string,
		options: {
			cls?: string;
			text?: string;
			attr?: Record<string, string>;
		} = {},
	) {
		const child = new ViewElement(tag, options.cls, options.attr);
		child.textContent = options.text ?? "";
		this.children.push(child);
		return child;
	}
	find(cls: string): ViewElement | undefined {
		if (this.cls.split(" ").includes(cls)) return this;
		for (const child of this.children) {
			const match = child.find(cls);
			if (match) return match;
		}
	}
	setAttribute(key: string, value: string) {
		this.attr[key] = value;
	}
	removeAttribute(key: string) {
		delete this.attr[key];
	}
	empty() {
		this.children = [];
	}
	addEventListener(name: string, handler: (event: unknown) => unknown) {
		this.handlers[name] = handler;
	}
	emit(name: string, event: object = {}) {
		return this.handlers[name]({
			target: this,
			currentTarget: this,
			...event,
		});
	}
}

let view: TranscriptView;
let content: ViewElement;

function control(name: string) {
	const el = content.find(`yt-transcript__${name}`);
	if (!el) throw new Error(`Missing control: ${name}`);
	return el;
}

function search(value: string) {
	const input = control("search-input");
	input.value = value;
	input.emit("input");
}

function copyFromMenu() {
	control("blocks").children[0].emit("contextmenu");
	if (!mockContextCopy) throw new Error("Missing context menu action");
	mockContextCopy();
}

function changeInterval(value: string) {
	const input = control("interval-input");
	input.value = value;
	return input.emit("change");
}

function quotes() {
	return control("blocks").children.map(
		(block) => block.children[1].textContent,
	);
}

function deferred() {
	let resolve!: () => void;
	let reject!: (error: Error) => void;
	const promise = new Promise<void>((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
}

const url = "https://www.youtube.com/watch?v=abcdefghijk";
const first = `[00:00](${url}&t=0) Alpha one `;
const second = `[00:02](${url}&t=2) Other two `;
const third = `[00:04](${url}&t=4) ALPHA three `;
const writeText = jest.fn<Promise<void>, [string]>();
const saveSettings = jest.fn<Promise<void>, []>();
const settings = { timestampMod: 1 };
const originalNavigator = Object.getOwnPropertyDescriptor(
	globalThis,
	"navigator",
);

beforeEach(async () => {
	mockContextCopy = undefined;
	jest.clearAllMocks();
	writeText.mockReset().mockResolvedValue(undefined);
	saveSettings.mockReset().mockResolvedValue(undefined);
	settings.timestampMod = 1;
	Object.defineProperty(globalThis, "navigator", {
		configurable: true,
		value: { clipboard: { writeText } },
	});
	await openView(url);
});

async function openView(url: string) {
	view = new TranscriptView(
		{} as WorkspaceLeaf,
		{ settings, saveSettings } as unknown as YTranscriptPlugin,
	);
	content = new ViewElement();
	view.contentEl = content as unknown as HTMLElement;
	await view.onOpen();
	loadVideo(url, ["Alpha one", "Other two", "ALPHA three"]);
}

function loadVideo(url: string, lines: string[]) {
	const result = view.setEphemeralState({
		url,
		transcript: {
			title: "Example",
			lines: lines.map((text, i) => ({
				text,
				offset: i * 2000 + 500,
				duration: 1000,
			})),
		},
	});
	expect(result).toBeUndefined();
}

afterEach(() => {
	if (originalNavigator) {
		Object.defineProperty(globalThis, "navigator", originalNavigator);
	} else {
		Reflect.deleteProperty(globalThis, "navigator");
	}
});

it("shows offline instructions when a panel reopens without a transcript", async () => {
	search("alpha");
	await view.onOpen();
	await view.setEphemeralState({});
	const hint = control("empty").textContent;
	expect(hint).toMatch(/command palette/i);
	expect(hint).toContain("Get YouTube transcript from url prompt");
	expect(content.find("yt-transcript__blocks")).toBeUndefined();
	expect(view.getDisplayText()).not.toContain("Example");
	expect(requestUrl).not.toHaveBeenCalled();
	expect(saveSettings).not.toHaveBeenCalled();
});

function pressKey(options: Partial<KeyboardEvent> = {}) {
	const event = {
		key: "Enter",
		preventDefault: jest.fn(),
		stopPropagation: jest.fn(),
		...options,
	};
	control("search-input").emit("keydown", event);
	return event;
}

function expectCurrent(index: number) {
	const blocks = control("blocks").children;
	expect(blocks.map((block) => block.attr["aria-current"])).toEqual(
		blocks.map((_, i) => (i === index ? "true" : undefined)),
	);
	expect(control("match-count").textContent).toBe(
		`Match ${index + 1} of ${blocks.length}`,
	);
}

describe("match navigation", () => {
	it("exposes named native controls and announces the current block", () => {
		expect(control("search-input").attr["aria-label"]).toBe(
			"Search transcript",
		);
		expect(control("match-count").attr.role).toBe("status");
		expect(control("match-count").textContent).toBe("");
		expect(control("navigation").hidden).toBe(true);
		expect(pressKey().preventDefault).not.toHaveBeenCalled();
		search("alpha");
		expect(control("navigation").hidden).toBe(false);
		for (const [name, label] of [
			["previous-match", "Previous match"],
			["next-match", "Next match"],
			["clear-search", "Clear search"],
		]) {
			const button = control(name);
			expect(button.tag).toBe("button");
			expect(button.attr["aria-label"]).toBe(label);
			expect(button.disabled).toBe(false);
		}
		expectCurrent(0);
	});

	it("cycles in both directions without rebuilding or focusing the results", () => {
		search("e");
		const [firstBlock, middleBlock, lastBlock] = control("blocks").children;
		control("previous-match").emit("click");
		expectCurrent(2);
		expect(lastBlock.scrollIntoView).toHaveBeenCalled();
		control("next-match").emit("click");
		expectCurrent(0);
		expect(firstBlock.scrollIntoView).toHaveBeenCalled();
		const enter = pressKey();
		expect(enter.preventDefault).toHaveBeenCalled();
		expect(enter.stopPropagation).toHaveBeenCalled();
		expectCurrent(1);
		expect(middleBlock.scrollIntoView).toHaveBeenCalled();
		pressKey();
		expectCurrent(2);
		pressKey();
		expectCurrent(0);
		pressKey({ shiftKey: true });
		expectCurrent(2);
		expect(lastBlock.scrollIntoView).toHaveBeenCalledTimes(3);
		expect(lastBlock.focus).not.toHaveBeenCalled();
		expect(saveSettings).not.toHaveBeenCalled();
	});

	it("ignores shortcuts, handled events and IME confirmation keys", () => {
		search("alpha");
		for (const options of [
			{ key: "Tab" },
			{ key: "ArrowDown" },
			{ ctrlKey: true },
			{ metaKey: true },
			{ altKey: true },
			{ defaultPrevented: true },
			{ isComposing: true },
			{ keyCode: 229 },
		]) {
			const event = pressKey(options);
			expect(event.preventDefault).not.toHaveBeenCalled();
			expect(event.stopPropagation).not.toHaveBeenCalled();
			expectCurrent(0);
		}
	});

	it("filters only after composition ends and ignores duplicate input events", async () => {
		loadVideo(url, ["字幕一", "文字", "字幕二"]);
		const input = control("search-input");
		search("字");
		input.emit("compositionstart");
		search("字mu");
		expect(pressKey().preventDefault).not.toHaveBeenCalled();
		expectCurrent(0);
		expect(quotes()).toHaveLength(3);
		input.value = "字幕";
		input.emit("compositionend");
		expect(quotes()).toEqual(["字幕一 ", "字幕二 "]);
		expectCurrent(0);
		const firstBlock = control("blocks").children[0];
		input.emit("input");
		expect(control("blocks").children[0]).toBe(firstBlock);
	});

	it("resets the position for new terms and counts grouped blocks, not occurrences", async () => {
		search("alpha");
		pressKey();
		control("blocks").scrollTop = 800;
		search("one");
		expect(control("blocks").scrollTop).toBe(0);
		expectCurrent(0);
		search("alpha");
		pressKey();
		changeInterval("2");
		expectCurrent(0);
		expect(quotes()).toEqual(["Alpha one Other two ", "ALPHA three "]);
		pressKey();
		changeInterval("3");
		expectCurrent(0);
		pressKey({ shiftKey: true });
		expectCurrent(0);
		expect(quotes()).toEqual(["Alpha one Other two ALPHA three "]);
	});

	it("returns to the top and copies the full transcript after clearing a match", () => {
		search("alpha");
		pressKey();
		control("blocks").scrollTop = 800;
		control("clear-search").emit("click");
		expect(control("blocks").scrollTop).toBe(0);
		expect(control("navigation").hidden).toBe(true);
		control("copy-all").emit("click");
		expect(writeText).toHaveBeenCalledWith(
			[first, second, third].join("\n"),
		);
	});

	it("disables navigation for no matches and clears back to all blocks", () => {
		search("alpha");
		pressKey();
		search("missing");
		expect(control("previous-match").disabled).toBe(true);
		expect(control("next-match").disabled).toBe(true);
		expect(pressKey().preventDefault).not.toHaveBeenCalled();
		expect(control("match-count").textContent).toBe("No matches");
		control("clear-search").emit("click");
		expect(control("search-input").value).toBe("");
		expect(control("search-input").focus).toHaveBeenCalled();
		expect(control("navigation").hidden).toBe(true);
		expect(control("match-count").textContent).toBe("");
		expect(quotes()).toHaveLength(3);
		expect(pressKey().preventDefault).not.toHaveBeenCalled();
		search("alpha");
		expectCurrent(0);
		search("");
		expect(
			control("blocks").children.every((el) => !el.attr["aria-current"]),
		).toBe(true);
	});

	it("discards the old results even when a video has no lines", async () => {
		search("alpha");
		pressKey();
		const oldInput = control("search-input");
		loadVideo(url, []);
		expect(control("empty").textContent).toBe(
			"No transcript found for this video.",
		);
		expect(content.find("yt-transcript__search-input")).toBeUndefined();
		const nextUrl = "https://youtu.be/zyxwvutsrqp";
		loadVideo(nextUrl, ["Next video", "Next line"]);
		oldInput.value = "other";
		oldInput.emit("input");
		expect(control("search-input").value).toBe("");
		expect(control("match-count").textContent).toBe("");
		expect(quotes()).toEqual(["Next video ", "Next line "]);
		search("next");
		expectCurrent(0);
		expect(control("blocks").children[0].children[0].href).toBe(
			`${nextUrl}?t=0`,
		);
	});

	it("keeps both copy actions scoped to all matches and drags the current block", () => {
		search("alpha");
		pressKey();
		control("copy-all").emit("click");
		copyFromMenu();
		const matches = [first, third].join("\n");
		expect(writeText.mock.calls).toEqual([[matches], [matches]]);
		const block = control("blocks").children[1];
		expect(block.draggable).toBe(true);
		const setData = jest.fn();
		block.emit("dragstart", { dataTransfer: { setData } });
		expect(setData).toHaveBeenCalledWith(
			"text/html",
			`<a href="${url}&t=4">00:04</a><span>ALPHA three </span>`,
		);
	});
});

describe.each([
	{
		name: "copy all",
		copy: () => control("copy-all").emit("click"),
		text: [first, second, third].join("\n"),
		message: "Copied transcript",
	},
	{
		name: "copy matches",
		copy: () => {
			search("aLpHa");
			control("copy-all").emit("click");
		},
		text: [first, third].join("\n"),
		message: "Copied 2 matching blocks",
	},
	{
		name: "context menu without a filter",
		copy: copyFromMenu,
		text: [first, second, third].join("\n"),
		message: "Copied transcript",
	},
	{
		name: "context menu with a filter",
		copy: () => {
			search("alpha");
			copyFromMenu();
		},
		text: [first, third].join("\n"),
		message: "Copied 2 matching blocks",
	},
	{
		name: "single block",
		copy: () => control("blocks").children[1].children[1].emit("click"),
		text: "Other two ",
		message: "Copied transcript block",
	},
	{
		name: "highlighted text",
		copy: () => {
			search("alpha");
			const span = control("blocks").children[0].children[1];
			span.emit("click", {
				target: {
					className: "yt-transcript__highlight",
					textContent: "Alpha",
				},
			});
		},
		text: "Alpha one ",
		message: "Copied transcript block",
	},
])("$name", ({ copy, text, message }) => {
	it("reports success only after the complete text has been written", async () => {
		const pending = deferred();
		writeText.mockReturnValueOnce(pending.promise);
		copy();
		expect(writeText).toHaveBeenCalledTimes(1);
		expect(writeText).toHaveBeenCalledWith(text);
		expect(Notice).not.toHaveBeenCalled();
		pending.resolve();
		await pending.promise;
		expect(Notice).toHaveBeenCalledTimes(1);
		expect(Notice).toHaveBeenCalledWith(message);
	});

	it.each(["rejection", "throw", "unavailable"])(
		"handles %s without exposing details",
		async (failure) => {
			const error = new Error("private clipboard details");
			if (failure === "rejection") {
				const pending = deferred();
				writeText.mockReturnValueOnce(pending.promise);
				copy();
				pending.reject(error);
				await expect(pending.promise).rejects.toBe(error);
			} else {
				if (failure === "throw") {
					writeText.mockImplementationOnce(() => {
						throw error;
					});
				} else {
					Reflect.deleteProperty(navigator, "clipboard");
				}
				copy();
			}
			expect(Notice).toHaveBeenCalledTimes(1);
			expect(Notice).toHaveBeenCalledWith("Could not copy to clipboard.");
		},
	);
});

it("does not copy anything when there are no matches", () => {
	search("missing");
	control("copy-all").emit("click");
	expect(control("match-count").textContent).toBe("No matches");
	expect(writeText).not.toHaveBeenCalled();
	expect(Notice).not.toHaveBeenCalled();
});

describe.each([
	["https://youtu.be/abcdefghijk", "https://youtu.be/abcdefghijk?t=2"],
	[`${url}&t=90&list=abc#part`, `${url}&t=2&list=abc#part`],
])("timestamp links for %s", (source, expected) => {
	beforeEach(async () => {
		await openView(source);
		search("other");
	});

	it("shows a single timestamp query parameter in the sidebar link", () => {
		const link = control("blocks").children[0].children[0];
		expect(link.textContent).toBe("00:02");
		expect(link.href).toBe(expected);
	});

	it("uses the same link in copied Markdown without changing the text", () => {
		control("copy-all").emit("click");
		expect(writeText).toHaveBeenCalledWith(
			`[00:02](${expected}) Other two `,
		);
	});
});

describe("timestamp interval", () => {
	it("returns void to DOM listeners and reports a rejected save without details", async () => {
		saveSettings.mockRejectedValueOnce(new Error("private settings"));
		expect(changeInterval("3")).toBeUndefined();
		await Promise.resolve();
		expect(Notice).toHaveBeenCalledWith(
			"Could not save Video2Knowledge settings.",
		);
	});

	it.each(["", "0", "-1", "2.5", "4x", "1e2"])(
		"restores the last valid value for %p without saving",
		async (value) => {
			changeInterval("3");
			changeInterval(value);
			expect(control("interval-input").value).toBe("3");
			expect(settings.timestampMod).toBe(3);
			expect(saveSettings).toHaveBeenCalledTimes(1);
			expect(quotes()).toEqual(["Alpha one Other two ALPHA three "]);
		},
	);

	it("searches, copies and clears the search using the changed interval", async () => {
		changeInterval("2");
		search("OTHER");
		expect(quotes()).toEqual(["Alpha one Other two "]);
		control("copy-all").emit("click");
		expect(writeText).toHaveBeenCalledWith(`${first}Other two `);
		search("");
		expect(quotes()).toEqual(["Alpha one Other two ", "ALPHA three "]);
	});

	it("shows the new grouping immediately while settings are saving", async () => {
		const pending = deferred();
		saveSettings.mockReturnValueOnce(pending.promise);
		search("other");
		changeInterval("2");
		expect(quotes()).toEqual(["Alpha one Other two "]);
		pending.resolve();
		await pending.promise;
	});

	it("keeps the latest interval and search when saves finish out of order", async () => {
		const slow = deferred();
		const fast = deferred();
		saveSettings
			.mockReturnValueOnce(slow.promise)
			.mockReturnValueOnce(fast.promise);
		changeInterval("2");
		changeInterval("3");
		search("three");
		fast.resolve();
		await fast.promise;
		slow.resolve();
		await slow.promise;
		expect(control("interval-input").value).toBe("3");
		expect(settings.timestampMod).toBe(3);
		expect(quotes()).toEqual(["Alpha one Other two ALPHA three "]);
	});
});
