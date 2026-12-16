import { App, ButtonComponent, Modal, TextComponent } from "obsidian";

interface NoteAction {
	path: string;
	action: "captions" | "transcription" | "summary";
	replace: boolean;
}

export class PromptModal extends Modal {
	private resolve!: (value: string) => void;
	private reject!: () => void;
	private settled = false;
	private value: string;
	private initialValue?: string;
	private readonly title: string;

	constructor(
		app: App,
		initialValue?: string,
		title = "YouTube URL",
		private readonly note?: NoteAction,
	) {
		super(app);
		this.initialValue = initialValue;
		this.value = initialValue || "";
		this.title = title;
	}

	onOpen(): void {
		this.titleEl.setText(this.title);
		if (this.note) {
			const { path, action, replace } = this.note;
			const region = action === "summary" ? "summary" : "transcript";
			this.contentEl.createEl("p", {
				text: path,
				cls: "v2k-target-note",
			});
			this.contentEl.createEl("p", {
				text: replace
					? `Replace the existing ${region} section in this note.`
					: `Add a new ${region} section to this note.`,
			});
			if (action === "summary")
				this.contentEl.createEl("p", {
					text: "Your local service may send transcript text to DeepSeek. API charges may apply.",
				});
		}
		this.createForm();
	}

	onClose(): void {
		this.contentEl.empty();
		if (!this.settled) {
			this.settled = true;
			this.reject();
		}
	}

	createForm(): void {
		// Input field
		const textInput = new TextComponent(this.contentEl);
		textInput.inputEl.setAttribute("aria-label", this.title);
		textInput.inputEl.addClass("yt-transcript__prompt-input");

		textInput.inputEl.addEventListener("keydown", (evt: KeyboardEvent) =>
			this.enterCallback(evt),
		);

		// Pre-populate with initial value if provided
		if (this.initialValue) {
			textInput.setValue(this.initialValue);
			// Select all text so user can easily replace it
			textInput.inputEl.select();
		}

		textInput.inputEl.focus();

		// Submit button
		const buttonDiv = this.contentEl.createDiv();
		buttonDiv.addClass("modal-button-container");
		new ButtonComponent(buttonDiv)
			.setButtonText("Cancel")
			.onClick(() => this.close());
		const label = this.note
			? {
					captions: "Fetch captions",
					transcription: "Transcribe locally",
					summary: "Generate summary",
				}[this.note.action]
			: "Submit";
		const submitButton = new ButtonComponent(buttonDiv);
		submitButton.setDisabled(!this.value.trim());
		textInput.onChange((value) => {
			this.value = value;
			submitButton.setDisabled(!value.trim());
		});
		submitButton.buttonEl.addClass("mod-cta");
		submitButton.setButtonText(label).onClick((evt: Event) => {
			this.resolveAndClose(evt);
		});
	}

	private enterCallback(evt: KeyboardEvent) {
		if (
			evt.key === "Enter" &&
			!evt.isComposing &&
			evt.keyCode !== 229 &&
			!evt.repeat &&
			!evt.defaultPrevented
		) {
			this.resolveAndClose(evt);
		}
	}

	private resolveAndClose(evt: Event | KeyboardEvent) {
		evt.preventDefault();
		if (this.settled || !this.value.trim()) return;
		this.settled = true;
		this.resolve(this.value.trim());
		this.close();
	}

	async openAndGetValue(
		resolve: (value: string) => void,
		reject: () => void,
	): Promise<void> {
		this.resolve = resolve;
		this.reject = reject;
		this.open();
	}
}
