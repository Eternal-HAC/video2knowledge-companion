import { ItemView, Menu, Notice, WorkspaceLeaf, setIcon } from "obsidian";

import { getTranscriptBlocks } from "src/transcript/blocks";
import { formatTimestamp } from "src/transcript/timestamp";
import type { TranscriptBlock, TranscriptResponse } from "src/transcript/types";
import { buildTimestampUrl } from "src/youtube/url";

import { highlightText } from "../highlight";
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

export class TranscriptView extends ItemView {
	plugin: YTranscriptPlugin;
	dataContainerEl?: HTMLElement;
	matchCountEl?: HTMLElement;
	videoTitle?: string;
	private currentUrl?: string;
	private currentData?: TranscriptResponse;
	private currentTimestampMod?: number;
	private currentSearch = "";

	constructor(leaf: WorkspaceLeaf, plugin: YTranscriptPlugin) {
		super(leaf);
		this.plugin = plugin;
	}

	async onOpen() {
		this.contentEl.empty();
		this.contentEl.createEl("h4", { text: "Transcript" });
	}

	async setEphemeralState(state: {
		url?: string;
		transcript?: TranscriptResponse;
	}): Promise<void> {
		const { url, transcript } = state;
		if (!url || !transcript) return;

		const { timestampMod } = this.plugin.settings;
		this.videoTitle = transcript.title;
		this.currentUrl = url;
		this.currentData = transcript;
		this.currentTimestampMod = timestampMod;
		this.currentSearch = "";

		this.contentEl.empty();

		const headerEl = this.contentEl.createEl("div", {
			cls: "yt-transcript__header",
		});
		headerEl.createEl("div", {
			text: transcript.title,
			cls: "yt-transcript__video-title",
			attr: { title: transcript.title },
		});

		if (transcript.lines.length === 0) {
			this.contentEl.createEl("div", {
				text: "No transcript found for this video.",
				cls: "yt-transcript__empty",
			});
			return;
		}

		const actionsEl = headerEl.createEl("div", {
			cls: "yt-transcript__actions",
		});
		this.renderSearchInput(actionsEl);
		this.renderIntervalInput(actionsEl);
		this.renderCopyAllButton(actionsEl);

		this.matchCountEl = headerEl.createEl("div", {
			cls: "yt-transcript__match-count",
		});

		this.dataContainerEl = this.contentEl.createEl("div", {
			cls: "yt-transcript__blocks",
		});
		this.renderTranscriptionBlocks();
	}

	private renderSearchInput(parentEl: HTMLElement) {
		const wrapperEl = parentEl.createEl("div", {
			cls: "yt-transcript__search",
		});
		const iconEl = wrapperEl.createEl("span", {
			cls: "yt-transcript__search-icon",
		});
		setIcon(iconEl, "search");
		const searchInputEl = wrapperEl.createEl("input", {
			cls: "yt-transcript__search-input",
		});
		searchInputEl.type = "text";
		searchInputEl.placeholder = "Search transcript";
		searchInputEl.addEventListener("input", () => {
			this.currentSearch = searchInputEl.value;
			this.renderTranscriptionBlocks();
		});
	}

	private renderIntervalInput(parentEl: HTMLElement) {
		const wrapperEl = parentEl.createEl("label", {
			cls: "yt-transcript__interval",
			attr: { title: "Lines grouped per timestamp" },
		});
		wrapperEl.createEl("span", {
			text: "Every",
			cls: "yt-transcript__interval-label",
		});
		const input = wrapperEl.createEl("input", {
			cls: "yt-transcript__interval-input",
		});
		input.type = "number";
		input.min = "1";
		input.step = "1";
		input.value = String(this.currentTimestampMod ?? 5);
		input.addEventListener("change", async () => {
			const parsed = parseTimestampInterval(input.value);
			if (parsed === null) {
				input.value = String(this.currentTimestampMod ?? 5);
				return;
			}
			this.currentTimestampMod = parsed;
			this.plugin.settings.timestampMod = parsed;
			this.renderTranscriptionBlocks();
			await this.plugin.saveSettings();
		});
	}

	private renderCopyAllButton(parentEl: HTMLElement) {
		const btn = parentEl.createEl("button", {
			cls: "yt-transcript__copy-all clickable-icon",
			attr: { "aria-label": "Copy all", title: "Copy all" },
		});
		setIcon(btn, "copy");
		btn.addEventListener("click", () => this.copyAll());
	}

	private updateMatchCount(searchValue: string, count: number) {
		if (!this.matchCountEl) return;
		if (searchValue === "") {
			this.matchCountEl.setText("");
			this.matchCountEl.hide();
			return;
		}
		this.matchCountEl.show();
		this.matchCountEl.setText(
			count === 0
				? "No matches"
				: count === 1
					? "1 match"
					: `${count} matches`,
		);
	}

	private getFilteredBlocks(): TranscriptBlock[] {
		if (!this.currentData || this.currentTimestampMod === undefined)
			return [];
		const search = this.currentSearch.toLowerCase();
		return getTranscriptBlocks(
			this.currentData.lines,
			this.currentTimestampMod,
		).filter((block) => block.quote.toLowerCase().includes(search));
	}

	private copyAll() {
		if (!this.currentUrl) return;
		return this.copyBlocks(
			this.currentUrl,
			this.getFilteredBlocks(),
			this.currentSearch,
		);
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
		return copyToClipboard(
			text,
			search
				? `Copied ${blocks.length} matching blocks`
				: "Copied transcript",
		);
	}

	private renderTranscriptionBlocks() {
		const dataContainerEl = this.dataContainerEl;
		const url = this.currentUrl;
		if (!dataContainerEl || !url) return;

		dataContainerEl.empty();

		const searchValue = this.currentSearch;
		const filteredBlocks = this.getFilteredBlocks();

		this.updateMatchCount(searchValue, filteredBlocks.length);

		if (searchValue !== "" && filteredBlocks.length === 0) {
			dataContainerEl.createEl("div", {
				text: "No matches.",
				cls: "yt-transcript__empty",
			});
			return;
		}

		const copyVisibleBlocks = () =>
			this.copyBlocks(url, filteredBlocks, searchValue);

		filteredBlocks.forEach((block) => {
			const { quote, quoteTimeOffset } = block;
			const blockContainerEl = createEl("div", {
				cls: "yt-transcript__transcript-block",
			});
			blockContainerEl.draggable = true;

			const linkEl = createEl("a", {
				text: formatTimestamp(quoteTimeOffset),
				cls: "external-link",
				attr: {
					href: buildTimestampUrl(url, quoteTimeOffset),
				},
			});

			const span = dataContainerEl.createEl("span", {
				text: quote,
				title: "Click to copy",
			});

			span.addEventListener("click", () =>
				copyToClipboard(quote, "Copied transcript block"),
			);

			if (searchValue !== "") highlightText(span, searchValue);

			blockContainerEl.appendChild(linkEl);
			blockContainerEl.appendChild(span);

			blockContainerEl.addEventListener(
				"dragstart",
				(event: DragEvent) => {
					event.dataTransfer?.setData(
						"text/html",
						blockContainerEl.innerHTML,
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

			dataContainerEl.appendChild(blockContainerEl);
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
