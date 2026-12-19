import { highlightText } from "src/obsidian/highlight";

it("highlights plain text in the panel's own document", () => {
	const replaceChild = jest.fn();
	const node = { nodeValue: "<x>Abc abc!", parentNode: { replaceChild } };
	const parts: unknown[] = [];
	const fragment = {
		append: (text: string) => parts.push(text),
		createSpan: (options: unknown) => parts.push(options),
	};
	const doc = {
		createTreeWalker: jest.fn(() => ({
			nextNode: jest.fn().mockReturnValueOnce(node),
		})),
	};
	const el = { ownerDocument: doc } as unknown as HTMLElement;
	Object.assign(globalThis, {
		NodeFilter: { SHOW_TEXT: 4 },
		createFragment: () => fragment,
	});
	try {
		highlightText(el, "abc");
		expect(parts).toEqual([
			"<x>",
			{ cls: "yt-transcript__highlight", text: "Abc" },
			" ",
			{ cls: "yt-transcript__highlight", text: "abc" },
			"!",
		]);
		expect(replaceChild).toHaveBeenCalledWith(fragment, node);
	} finally {
		Reflect.deleteProperty(globalThis, "NodeFilter");
		Reflect.deleteProperty(globalThis, "createFragment");
	}
});
