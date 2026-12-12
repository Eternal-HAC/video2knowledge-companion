import { Notice, type WorkspaceLeaf } from "obsidian";

import type YTranscriptPlugin from "src/obsidian/plugin";
import { TranscriptView } from "src/obsidian/views/transcript-view";

let mockContextCopy: (() => void) | undefined;

jest.mock("obsidian", () => ({
	...jest.requireActual("obsidian"),
	Notice: jest.fn(),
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
	href?: string;
	children: ViewElement[] = [];
	handlers: Record<string, (event: unknown) => unknown> = {};
	createEl = createElement;
	hide() {}
	show() {}
	setText(text: string) {
		this.textContent = text;
	}
	empty() {
		this.children = [];
	}
	appendChild(child: ViewElement) {
		this.children.push(child);
	}
	addEventListener(name: string, handler: (event: unknown) => unknown) {
		this.handlers[name] = handler;
	}
	emit(name: string, target: unknown = this) {
		return this.handlers[name]({ target, currentTarget: this });
	}
}

const controls = new Map<string, ViewElement>();

function createElement(
	_tag: string,
	options: { cls?: string; text?: string; attr?: { href?: string } },
) {
	const el = new ViewElement();
	el.textContent = options.text ?? "";
	el.href = options.attr?.href;
	if (options.cls) controls.set(options.cls.split(" ")[0], el);
	return el;
}

function control(name: string) {
	return controls.get(`yt-transcript__${name}`)!;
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
	controls.clear();
	mockContextCopy = undefined;
	jest.clearAllMocks();
	writeText.mockReset().mockResolvedValue(undefined);
	saveSettings.mockReset().mockResolvedValue(undefined);
	settings.timestampMod = 1;
	Object.defineProperty(globalThis, "navigator", {
		configurable: true,
		value: { clipboard: { writeText } },
	});
	Object.defineProperty(globalThis, "createEl", {
		configurable: true,
		value: createElement,
	});
	await openView(url);
});

async function openView(url: string) {
	const view = new TranscriptView(
		{} as WorkspaceLeaf,
		{ settings, saveSettings } as unknown as YTranscriptPlugin,
	);
	view.contentEl = new ViewElement() as unknown as HTMLElement;
	await view.setEphemeralState({
		url,
		transcript: {
			title: "Example",
			lines: ["Alpha one", "Other two", "ALPHA three"].map((text, i) => ({
				text,
				offset: i * 2000 + 500,
				duration: 1000,
			})),
		},
	});
}

afterEach(() => {
	Reflect.deleteProperty(globalThis, "createEl");
	if (originalNavigator) {
		Object.defineProperty(globalThis, "navigator", originalNavigator);
	} else {
		Reflect.deleteProperty(globalThis, "navigator");
	}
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
				className: "yt-transcript__highlight",
				textContent: "Alpha",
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
	it.each(["", "0", "-1", "2.5", "4x", "1e2"])(
		"restores the last valid value for %p without saving",
		async (value) => {
			await changeInterval("3");
			await changeInterval(value);
			expect(control("interval-input").value).toBe("3");
			expect(settings.timestampMod).toBe(3);
			expect(saveSettings).toHaveBeenCalledTimes(1);
			expect(quotes()).toEqual(["Alpha one Other two ALPHA three "]);
		},
	);

	it("searches, copies and clears the search using the changed interval", async () => {
		await changeInterval("2");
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
		const saving = changeInterval("2");
		expect(quotes()).toEqual(["Alpha one Other two "]);
		pending.resolve();
		await saving;
	});

	it("keeps the latest interval and search when saves finish out of order", async () => {
		const slow = deferred();
		const fast = deferred();
		saveSettings
			.mockReturnValueOnce(slow.promise)
			.mockReturnValueOnce(fast.promise);
		const earlier = changeInterval("2");
		const latest = changeInterval("3");
		search("three");
		fast.resolve();
		await latest;
		slow.resolve();
		await earlier;
		expect(control("interval-input").value).toBe("3");
		expect(settings.timestampMod).toBe(3);
		expect(quotes()).toEqual(["Alpha one Other two ALPHA three "]);
	});
});
