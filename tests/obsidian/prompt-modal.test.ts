import type { App } from "obsidian";
import { PromptModal } from "src/obsidian/modals/prompt-modal";

const paragraphs: string[] = [];
const buttons = new Map<string, (e: Event) => void>();
let keydown: (event: Partial<KeyboardEvent>) => void;
let change: (value: string) => void;
let disabled: boolean;

jest.mock("obsidian", () => ({
	Modal: class {
		titleEl = { setText: jest.fn() };
		contentEl = {
			empty: jest.fn(),
			createEl: (_: string, { text }: { text: string }) =>
				paragraphs.push(text),
			createDiv: () => ({ addClass: jest.fn() }),
		};
		open(this: PromptModal) {
			this.onOpen();
		}
		close(this: PromptModal) {
			this.onClose();
		}
	},
	TextComponent: class {
		inputEl = {
			addClass: jest.fn(),
			setAttribute: jest.fn(),
			select: jest.fn(),
			focus: jest.fn(),
			addEventListener: (_: string, fn: typeof keydown) => {
				keydown = fn;
			},
		};
		setValue = jest.fn();
		onChange(fn: typeof change) {
			change = fn;
		}
	},
	ButtonComponent: class {
		buttonEl = { addClass: jest.fn() };
		label = "";
		setButtonText(label: string) {
			this.label = label;
			return this;
		}
		setDisabled(value: boolean) {
			disabled = value;
		}
		onClick(fn: (e: Event) => void) {
			buttons.set(this.label, fn);
		}
	},
}));

async function openPrompt(
	action?: "captions" | "transcription" | "summary",
	replace = false,
) {
	paragraphs.length = 0;
	buttons.clear();
	const modal = new PromptModal(
		{} as App,
		"  https://youtu.be/example  ",
		"Video URL",
		action ? { path: "Folder/A & B.md", action, replace } : undefined,
	);
	const resolve = jest.fn(),
		reject = jest.fn();
	expect(modal.openAndGetValue(resolve, reject)).toBeUndefined();
	return { resolve, reject };
}
const enter = { key: "Enter", preventDefault: jest.fn() };

it.each([
	["summary", "Generate summary", "summary"],
	["captions", "Fetch captions", "transcript"],
	["transcription", "Transcribe locally", "transcript"],
] as const)(
	"previews the correct target and disclosure for %s",
	async (action, label, region) => {
		await openPrompt(action, true);
		expect(paragraphs[0]).toBe("Folder/A & B.md");
		expect(paragraphs[1]).toContain("Replace the existing " + region);
		expect(paragraphs.join(" ").includes("API charges")).toBe(
			action === "summary",
		);
		expect(buttons.has(label)).toBe(true);
	},
);
it("ignores composition, repeat, handled Enter and blank input, then settles once", async () => {
	const { resolve, reject } = await openPrompt("summary");
	expect(paragraphs[1]).toContain("Add a new summary");
	for (const flag of [
		{ isComposing: true },
		{ keyCode: 229 },
		{ repeat: true },
		{ defaultPrevented: true },
	])
		keydown({ ...enter, ...flag });
	change("  ");
	expect(disabled).toBe(true);
	keydown(enter);
	expect(resolve).not.toHaveBeenCalled();
	change("  abc  ");
	expect(disabled).toBe(false);
	keydown(enter);
	keydown(enter);
	expect(resolve).toHaveBeenCalledTimes(1);
	expect(resolve).toHaveBeenCalledWith("abc");
	expect(reject).not.toHaveBeenCalled();
});
it("cancels without accepting a late submission", async () => {
	const { resolve, reject } = await openPrompt("summary");
	buttons.get("Cancel")!(new Event("click"));
	keydown(enter);
	expect(reject).toHaveBeenCalledTimes(1);
	expect(resolve).not.toHaveBeenCalled();
});
it("keeps the sidebar prompt independent of note writes", async () => {
	const { resolve } = await openPrompt();
	expect(paragraphs).toEqual([]);
	buttons.get("Submit")!(new Event("click"));
	expect(resolve).toHaveBeenCalledWith("https://youtu.be/example");
});
