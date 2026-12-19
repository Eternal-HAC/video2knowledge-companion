import { ItemView, Menu, Notice, WorkspaceLeaf, setIcon } from "obsidian";

import { getTranscriptBlocks } from "src/transcript/blocks";
import { formatTimestamp } from "src/transcript/timestamp";
import type { TranscriptBlock, TranscriptResponse } from "src/transcript/types";
import { buildTimestampUrl } from "src/youtube/url";

import { highlightText } from "../highlight";
import { isImeKey } from "../ime";
import type YTranscriptPlugin from "../plugin";
import { parseTimestampInterval } from "../timestamp-interval";

export const TRANSCRIPT_TYPE_VIEW = "transcript-view";

async function copyToClipboard(text: string, successMessage: string) {
	try {
		await navigator.clipboard.writeText(text);
	} catch {
		new Notice("Could not copy to clipboard.");
		return;
	}
	new Notice(successMessage);
}

function iconButton(
	parent: HTMLElement,
	name: string,
	icon: string,
	label: string,
	shortcut?: string,
) {
	const button = parent.createEl("button", {
		cls: `yt-transcript__${name} clickable-icon`,
		attr: {
			type: "button",
			"aria-label": label,
			title: shortcut ? `${label} (${shortcut})` : label,
		},
	});
	if (shortcut) button.setAttribute("aria-keyshortcuts", shortcut);
	setIcon(button, icon);
	return button;
}

export class TranscriptView extends ItemView {
	plugin: YTranscriptPlugin;
	videoTitle?: string;

	constructor(leaf: WorkspaceLeaf, plugin: YTranscriptPlugin) {
		super(leaf);
		this.plugin = plugin;
	}

	async onOpen() {
		this.videoTitle = undefined;
		this.contentEl.empty();
		this.contentEl.createEl("h4", { text: "Transcript" });
		this.contentEl.createEl("p", {
			cls: "yt-transcript__empty",
			text: "Run “Get YouTube transcript from url prompt” from the command palette. Paste the video URL and select Submit.",
		});
	}

	setEphemeralState(state: {
		url?: string;
		transcript?: TranscriptResponse;
	}): void {
		const { url, transcript } = state;
		if (!url || !transcript) return;

		this.videoTitle = transcript.title;
		this.contentEl.empty();
		const readerEl = this.contentEl.createDiv({
			cls: "yt-transcript__reader",
		});
		const headerEl = readerEl.createDiv({
			cls: "yt-transcript__header",
		});
		headerEl.createDiv({
			text: transcript.title,
			cls: "yt-transcript__video-title",
			attr: { title: transcript.title },
		});

		if (transcript.lines.length === 0) {
			readerEl.createDiv({
				text: "No transcript found for this video.",
				cls: "yt-transcript__empty",
			});
			return;
		}

		const actionsEl = headerEl.createDiv({
			cls: "yt-transcript__actions",
		});
		const dataContainerEl = readerEl.createDiv({
			cls: "yt-transcript__blocks",
		});
		const navigation = this.renderNavigation(headerEl, dataContainerEl);
		let blocks = getTranscriptBlocks(
			transcript.lines,
			this.plugin.settings.timestampMod,
		);
		let visibleBlocks = blocks;
		let search = "";
		const refresh = () => {
			const needle = search.toLowerCase();
			visibleBlocks = needle
				? blocks.filter((block) =>
						block.quote.toLowerCase().includes(needle),
					)
				: blocks;
			this.renderTranscriptionBlocks(
				dataContainerEl,
				url,
				visibleBlocks,
				search,
			);
			navigation.reset(search, visibleBlocks.length);
		};

		const setSearch = (value: string) => {
			if (value === search) return;
			search = value;
			refresh();
		};
		const input = this.renderSearchInput(
			actionsEl,
			setSearch,
			navigation.move,
		);
		navigation.clear.addEventListener("click", () => {
			input.value = "";
			setSearch("");
			input.focus();
		});
		this.renderIntervalInput(actionsEl, (value) => {
			blocks = getTranscriptBlocks(transcript.lines, value);
			refresh();
		});
		const copy = iconButton(actionsEl, "copy-all", "copy", "Copy all");
		copy.addEventListener("click", () =>
			this.copyBlocks(url, visibleBlocks, search),
		);
		refresh();
	}

	private renderSearchInput(
		parentEl: HTMLElement,
		onSearch: (value: string) => void,
		move: (step: number) => boolean,
	) {
		const wrapperEl = parentEl.createDiv({
			cls: "yt-transcript__search",
		});
		const iconEl = wrapperEl.createSpan({
			cls: "yt-transcript__search-icon",
		});
		setIcon(iconEl, "search");
		const searchInputEl = wrapperEl.createEl("input", {
			cls: "yt-transcript__search-input",
			attr: {
				"aria-label": "Search transcript",
				title: "Enter for next match, Shift+Enter for previous match",
				autocomplete: "off",
			},
		});
		searchInputEl.type = "text";
		searchInputEl.placeholder = "Search transcript";
		let composing = false;
		searchInputEl.addEventListener("compositionstart", () => {
			composing = true;
		});
		searchInputEl.addEventListener("compositionend", () => {
			composing = false;
			onSearch(searchInputEl.value);
		});
		searchInputEl.addEventListener("input", (event) => {
			if (composing || ("isComposing" in event && event.isComposing))
				return;
			onSearch(searchInputEl.value);
		});
		searchInputEl.addEventListener("keydown", (event) => {
			if (
				event.key !== "Enter" ||
				event.defaultPrevented ||
				event.ctrlKey ||
				event.metaKey ||
				event.altKey ||
				composing ||
				isImeKey(event)
			)
				return;
			if (move(event.shiftKey ? -1 : 1)) {
				event.preventDefault();
				event.stopPropagation();
			}
		});
		return searchInputEl;
	}

	private renderNavigation(header: HTMLElement, blocks: HTMLElement) {
		const navigation = header.createDiv({
			cls: "yt-transcript__navigation",
		});
		const status = navigation.createSpan({
			cls: "yt-transcript__match-count",
			attr: {
				role: "status",
				"aria-live": "polite",
				"aria-atomic": "true",
			},
		});
		const previous = iconButton(
			navigation,
			"previous-match",
			"chevron-up",
			"Previous match",
			"Shift+Enter",
		);
		const next = iconButton(
			navigation,
			"next-match",
			"chevron-down",
			"Next match",
			"Enter",
		);
		const clear = iconButton(
			navigation,
			"clear-search",
			"x",
			"Clear search",
		);
		let current = 0;
		let count = 0;

		const markCurrent = () => {
			blocks.children[current].setAttribute("aria-current", "true");
			status.textContent = `Match ${current + 1} of ${count}`;
		};
		const move = (step: number) => {
			if (!count) return false;
			blocks.children[current].removeAttribute("aria-current");
			current = (current + step + count) % count;
			markCurrent();
			blocks.children[current].scrollIntoView({
				block: "nearest",
				inline: "nearest",
			});
			return true;
		};
		previous.addEventListener("click", () => move(-1));
		next.addEventListener("click", () => move(1));

		const reset = (search: string, total: number) => {
			current = 0;
			count = search ? total : 0;
			blocks.scrollTop = 0;
			navigation.hidden = !search;
			previous.disabled = !count;
			next.disabled = !count;
			if (count) markCurrent();
			else status.textContent = search ? "No matches" : "";
		};
		return { move, reset, clear };
	}

	private renderIntervalInput(
		parentEl: HTMLElement,
		onChange: (value: number) => void,
	) {
		const wrapperEl = parentEl.createEl("label", {
			cls: "yt-transcript__interval",
			attr: { title: "Lines grouped per timestamp" },
		});
		wrapperEl.createSpan({
			text: "Every",
			cls: "yt-transcript__interval-label",
		});
		const input = wrapperEl.createEl("input", {
			cls: "yt-transcript__interval-input",
		});
		input.type = "number";
		input.min = "1";
		input.step = "1";
		let interval = this.plugin.settings.timestampMod;
		input.value = String(interval);
		input.addEventListener("change", () => {
			const parsed = parseTimestampInterval(input.value);
			if (parsed === null) {
				input.value = String(interval);
				return;
			}
			interval = parsed;
			this.plugin.settings.timestampMod = parsed;
			onChange(parsed);
			this.plugin.saveSettings().catch(() => {
				new Notice("Could not save Video2Knowledge settings.");
			});
		});
	}

	private copyBlocks(url: string, blocks: TranscriptBlock[], search: string) {
		if (blocks.length === 0) return;
		const text = blocks
			.map((block) => {
				const { quote, quoteTimeOffset } = block;
				const href = buildTimestampUrl(url, quoteTimeOffset);
				return `[${formatTimestamp(quoteTimeOffset)}](${href}) ${quote}`;
			})
			.join("\n");
		void copyToClipboard(
			text,
			search
				? `Copied ${blocks.length} matching blocks`
				: "Copied transcript",
		);
	}

	private renderTranscriptionBlocks(
		dataContainerEl: HTMLElement,
		url: string,
		filteredBlocks: TranscriptBlock[],
		searchValue: string,
	) {
		dataContainerEl.empty();

		if (searchValue !== "" && filteredBlocks.length === 0) {
			dataContainerEl.createDiv({
				text: "Try a different search.",
				cls: "yt-transcript__empty",
			});
			return;
		}

		const copyVisibleBlocks = () =>
			this.copyBlocks(url, filteredBlocks, searchValue);

		filteredBlocks.forEach((block) => {
			const { quote, quoteTimeOffset } = block;
			const blockContainerEl = dataContainerEl.createDiv({
				cls: "yt-transcript__transcript-block",
			});
			blockContainerEl.draggable = true;

			const linkEl = blockContainerEl.createEl("a", {
				text: formatTimestamp(quoteTimeOffset),
				cls: "external-link",
				attr: {
					href: buildTimestampUrl(url, quoteTimeOffset),
				},
			});

			const span = blockContainerEl.createSpan({
				text: quote,
				title: "Click to copy",
			});

			span.addEventListener(
				"click",
				() => void copyToClipboard(quote, "Copied transcript block"),
			);

			if (searchValue !== "") highlightText(span, searchValue);

			blockContainerEl.addEventListener(
				"dragstart",
				(event: DragEvent) => {
					event.dataTransfer?.setData(
						"text/html",
						linkEl.outerHTML + span.outerHTML,
					);
				},
			);

			blockContainerEl.addEventListener(
				"contextmenu",
				(event: MouseEvent) => {
					const menu = new Menu();
					menu.addItem((item) =>
						item.setTitle("Copy all").onClick(copyVisibleBlocks),
					);
					menu.showAtPosition({ x: event.clientX, y: event.clientY });
				},
			);
		});
	}

	getViewType(): string {
		return TRANSCRIPT_TYPE_VIEW;
	}
	getDisplayText(): string {
		return `Video: ${this.videoTitle ?? "No name"}`;
	}
	getIcon(): string {
		return "scroll";
	}
}
