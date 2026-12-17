import { Notice } from "obsidian";

import {
	SummaryRunError,
	TranscriptionRunError,
	type TranscriptionTask,
} from "src/video2knowledge/types";

export const NOTE_CHANGED_BEFORE_SUBMISSION =
	"The target note changed. No task was submitted. Review the note and try again.";

export function serviceCheckNotice(
	error: unknown,
	stopped: boolean,
): string | null {
	const kind =
		error instanceof SummaryRunError ||
		error instanceof TranscriptionRunError
			? error.kind
			: null;
	if (stopped || kind === "cancelled")
		return "Service check stopped. No task was submitted.";
	if (kind === "timeout")
		return "The local service check timed out. No task was submitted.";
	return null;
}

export type LocalTaskKind = "transcription" | "summary";

export interface LocalTaskProgress {
	submitting?(): void;
	requestRetry?(): Promise<boolean>;
	isCancelled(): boolean;
	update(task: TranscriptionTask): void;
	close(): void;
}

export type LocalTaskProgressFactory = (
	kind: LocalTaskKind,
) => LocalTaskProgress;

export interface LocalTaskProgressSurface {
	setRetry?: (retry: (() => void) | null) => void;
	setMessage(message: string): void;
	setCancelDisabled(disabled: boolean): void;
	hide(): void;
}

export interface LocalTaskStatusSurface {
	setMessage(message: string): void;
	setVisible(visible: boolean): void;
}

const LABELS: Record<LocalTaskKind, string> = {
	transcription: "Local transcription",
	summary: "DeepSeek summary",
};

const STATUS_LABELS: Record<TranscriptionTask["status"], string> = {
	pending: "pending",
	queued: "queued",
	processing: "processing",
	cancelling: "backend cancellation in progress",
	completed: "reading result…",
	failed: "task failed",
	cancelled: "task cancelled",
};

export class LocalTaskStatusTracker {
	private readonly active = new Map<number, string>();
	private nextId = 0;
	private visible = false;

	constructor(private readonly surface: LocalTaskStatusSurface) {}

	open(initialMessage: string): LocalTaskProgressSurface {
		const id = this.nextId++;
		let closed = false;
		this.active.set(id, initialMessage);
		this.render();

		return {
			setMessage: (message) => {
				if (closed) return;
				this.active.set(id, message);
				this.render();
			},
			setCancelDisabled: () => {},
			hide: () => {
				if (closed) return;
				closed = true;
				this.active.delete(id);
				this.render();
			},
		};
	}

	private render(): void {
		if (this.active.size === 0) {
			if (this.visible) {
				this.visible = false;
				this.surface.setVisible(false);
			}
			return;
		}
		const message =
			this.active.size === 1
				? this.active.values().next().value
				: `Video2Knowledge: ${this.active.size} local tasks running.`;
		this.surface.setMessage(message ?? "Video2Knowledge task running.");
		if (!this.visible) {
			this.visible = true;
			this.surface.setVisible(true);
		}
	}
}

export class LocalTaskProgressController implements LocalTaskProgress {
	private cancelled = false;
	private submitted = false;
	private closed = false;
	private finishRetry?: (retry: boolean) => void;

	constructor(
		private readonly kind: LocalTaskKind,
		private readonly surface: LocalTaskProgressSurface,
	) {}

	submitting(): void {
		if (this.closed || this.cancelled) return;
		this.submitted = true;
		this.surface.setMessage(LABELS[this.kind] + ": submitting task…");
	}

	requestRetry(): Promise<boolean> {
		if (
			this.closed ||
			this.cancelled ||
			this.finishRetry ||
			!this.surface.setRetry
		)
			return Promise.resolve(false);
		return new Promise((resolve) => {
			this.submitted = true;
			const start = performance.now();
			const wallStart = Date.now();
			// A suspended renderer may resume with a click queued ahead of its timer.
			const remaining = () =>
				30000 -
				Math.max(performance.now() - start, Date.now() - wallStart);
			const tick = () => {
				const seconds = Math.ceil(remaining() / 1000);
				if (seconds <= 0) {
					finish(false);
					return;
				}
				this.surface.setMessage(
					LABELS[this.kind] +
						": read failed. Retry within " +
						seconds +
						"s without creating another task.",
				);
			};
			const timer = setInterval(tick, 1000);
			const finish = (retry: boolean) => {
				if (this.finishRetry !== finish) return;
				this.finishRetry = undefined;
				clearInterval(timer);
				const accepted = retry && remaining() > 0;
				this.surface.setRetry?.(null);
				if (accepted)
					this.surface.setMessage(
						`${LABELS[this.kind]}: reading the same task again…`,
					);
				resolve(accepted);
			};
			this.finishRetry = finish;
			this.surface.setRetry?.(() => finish(true));
			tick();
		});
	}

	cancel(): void {
		if (this.closed || this.cancelled) return;
		this.cancelled = true;
		this.finishRetry?.(false);
		this.surface.setCancelDisabled(true);
		this.surface.setMessage(
			this.submitted
				? LABELS[this.kind] +
						": stopping local wait; the backend task may continue."
				: LABELS[this.kind] + ": stopped before submission.",
		);
	}

	isCancelled(): boolean {
		return this.cancelled;
	}

	update(task: TranscriptionTask): void {
		if (this.closed || this.cancelled) return;
		this.submitted = true;
		if (task.status === "completed") {
			this.surface.setMessage(
				LABELS[this.kind] + ": " + STATUS_LABELS.completed,
			);
			return;
		}
		const percent = formatProgress(task.progress);
		this.surface.setMessage(
			`${LABELS[this.kind]}: ${STATUS_LABELS[task.status]}${percent}.`,
		);
	}

	close(): void {
		if (this.closed) return;
		this.closed = true;
		this.finishRetry?.(false);
		this.surface.hide();
	}
}

export function createLocalTaskProgress(
	kind: LocalTaskKind,
	mirror?: LocalTaskProgressSurface,
): LocalTaskProgress {
	const notice = new Notice("", 0);
	let message = `${LABELS[kind]}: checking local service…`;
	let cancelDisabled = false;
	let retry: (() => void) | null = null;
	let messageNode: Text | undefined;
	const render = () => {
		const fragment = document.createDocumentFragment();
		messageNode = document.createTextNode(message);
		fragment.append(messageNode);
		if (retry) {
			const read = document.createElement("button");
			read.className = "video2knowledge-task-progress__cancel";
			read.textContent = "Retry read";
			const onRetry = retry;
			read.addEventListener("click", (event) => {
				event?.stopPropagation();
				onRetry();
			});
			fragment.append(read);
		}
		const button = document.createElement("button");
		button.className = "video2knowledge-task-progress__cancel";
		button.textContent = "Stop waiting";
		button.disabled = cancelDisabled;
		button.addEventListener("click", () => controller.cancel());
		fragment.append(button);
		notice.setMessage(fragment);
	};
	const controller = new LocalTaskProgressController(kind, {
		setRetry: (next) => {
			retry = next;
			messageNode = undefined;
		},
		setMessage: (nextMessage) => {
			message = nextMessage;
			if (messageNode) messageNode.textContent = message;
			else render();
			mirror?.setMessage(nextMessage);
		},
		setCancelDisabled: (disabled) => {
			cancelDisabled = disabled;
			render();
			mirror?.setCancelDisabled(disabled);
		},
		hide: () => {
			notice.hide();
			mirror?.hide();
		},
	});
	render();
	return controller;
}

export function createTrackedLocalTaskProgressFactory(
	tracker: LocalTaskStatusTracker,
): LocalTaskProgressFactory {
	return (kind) =>
		createLocalTaskProgress(
			kind,
			tracker.open(`${LABELS[kind]}: checking local service…`),
		);
}

function formatProgress(progress: number | undefined): string {
	if (
		typeof progress !== "number" ||
		!Number.isFinite(progress) ||
		progress < 0 ||
		progress > 100
	) {
		return "";
	}
	return ` (${Math.round(progress)}%)`;
}
