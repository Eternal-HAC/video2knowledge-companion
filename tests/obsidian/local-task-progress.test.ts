jest.mock("obsidian", () => ({
	Notice: class MockNotice {
		static instances: MockNotice[] = [];
		messages: unknown[] = [];
		hide = jest.fn();
		constructor(_message: string, _duration: number) {
			MockNotice.instances.push(this);
		}
		setMessage(message: unknown) {
			this.messages.push(message);
			return this;
		}
	},
}));

import { Notice } from "obsidian";
import {
	SummaryRunError,
	TranscriptionRunError,
} from "src/video2knowledge/types";

import {
	createLocalTaskProgress,
	serviceCheckNotice,
	createTrackedLocalTaskProgressFactory,
	LocalTaskProgressController,
	LocalTaskStatusTracker,
	type LocalTaskProgressSurface,
	type LocalTaskStatusSurface,
} from "src/obsidian/local-task-progress";

interface FakeNode {
	type: "fragment" | "text" | "button";
	textContent?: string;
	className?: string;
	disabled?: boolean;
	children: FakeNode[];
	click?: () => void;
}

interface MockNoticeInstance {
	messages: FakeNode[];
	hide: jest.Mock;
}

function createSurface() {
	const messages: string[] = [];
	const disabled: boolean[] = [];
	let hides = 0;
	const surface: LocalTaskProgressSurface = {
		setMessage: (message) => messages.push(message),
		setCancelDisabled: (value) => disabled.push(value),
		hide: () => {
			hides += 1;
		},
	};
	return { surface, messages, disabled, hides: () => hides };
}

function createStatusSurface() {
	const messages: string[] = [];
	const visibility: boolean[] = [];
	const surface: LocalTaskStatusSurface = {
		setMessage: (message) => messages.push(message),
		setVisible: (visible) => visibility.push(visible),
	};
	return { surface, messages, visibility };
}

describe("service check notices", () => {
	it.each([SummaryRunError, TranscriptionRunError])(
		"distinguishes timeout and cancellation before submission for %p",
		(RunError) => {
			expect(
				serviceCheckNotice(new RunError("timeout", "secret"), false),
			).toBe("The local service check timed out. No task was submitted.");
			expect(
				serviceCheckNotice(new RunError("cancelled", "secret"), false),
			).toBe("Service check stopped. No task was submitted.");
		},
	);
	it("preserves other failures unless stopped", () => {
		expect(serviceCheckNotice(new Error("private"), false)).toBeNull();
		expect(serviceCheckNotice(new Error("private"), true)).toBe(
			"Service check stopped. No task was submitted.",
		);
	});
});

describe("LocalTaskProgressController", () => {
	it("shows only a bounded status and valid rounded percentage", () => {
		const state = createSurface();
		const progress = new LocalTaskProgressController(
			"transcription",
			state.surface,
		);
		progress.update({
			taskId: "secret-task-id",
			status: "processing",
			progress: 42.6,
			progressMessage: "token=secret",
			stepName: "private path",
		});
		expect(state.messages).toEqual([
			"Local transcription: processing (43%).",
		]);
		expect(state.messages[0]).not.toContain("secret");
		expect(state.messages[0]).not.toContain("private");
	});

	it.each([-1, 101, Number.NaN, Number.POSITIVE_INFINITY])(
		"omits an invalid progress value %p",
		(value) => {
			const state = createSurface();
			const progress = new LocalTaskProgressController(
				"summary",
				state.surface,
			);
			progress.update({
				taskId: "t-1",
				status: "queued",
				progress: value,
			});
			expect(state.messages).toEqual(["DeepSeek summary: queued."]);
		},
	);

	it("turns the cancel action into local cancellation exactly once", () => {
		const state = createSurface();
		const progress = new LocalTaskProgressController(
			"transcription",
			state.surface,
		);
		progress.cancel();
		progress.cancel();
		expect(progress.isCancelled()).toBe(true);
		expect(state.disabled).toEqual([true]);
		expect(state.messages).toEqual([
			"Local transcription: stopped before submission.",
		]);
	});

	it("ignores updates after cancellation and hides exactly once", () => {
		const state = createSurface();
		const progress = new LocalTaskProgressController(
			"summary",
			state.surface,
		);
		progress.cancel();
		progress.update({ taskId: "t-1", status: "completed" });
		progress.close();
		progress.close();
		progress.update({ taskId: "t-1", status: "failed" });
		expect(state.messages).toHaveLength(1);
		expect(state.hides()).toBe(1);
	});
});

describe("createLocalTaskProgress", () => {
	const originalFragment = globalThis.createFragment;
	beforeEach(() => {
		(Notice as unknown as { instances: MockNoticeInstance[] }).instances =
			[];
		globalThis.createFragment = () => {
			const children: FakeNode[] = [];
			return {
				type: "fragment",
				children,
				createSpan: ({ text }: { text: string }) => {
					const span: FakeNode = {
						type: "text",
						textContent: text,
						children: [],
					};
					children.push(span);
					return span;
				},
				createEl: (
					_tag: string,
					{ text, cls }: { text: string; cls: string },
				) => {
					const button: FakeNode = {
						type: "button",
						textContent: text,
						className: cls,
						children: [],
					};
					children.push(button);
					return Object.assign(button, {
						addEventListener: (
							_event: string,
							handler: () => void,
						) => {
							button.click = handler;
						},
					});
				},
			} as unknown as DocumentFragment;
		};
	});

	afterAll(() => {
		globalThis.createFragment = originalFragment;
	});

	it("keeps the retry button focused while counting down and clears the clock on retry", async () => {
		jest.useFakeTimers();
		try {
			const state = createStatusSurface();
			const progress = createTrackedLocalTaskProgressFactory(
				new LocalTaskStatusTracker(state.surface),
			)("summary");
			const notice = (
				Notice as unknown as { instances: MockNoticeInstance[] }
			).instances[0];
			const pending = progress.requestRetry!();
			const initial = notice.messages[notice.messages.length - 1];
			expect(initial.children[0].textContent).toContain("30s");
			jest.advanceTimersByTime(29000);
			expect(initial.children[0].textContent).toContain("1s");
			expect(state.messages[state.messages.length - 1]).toBe(
				initial.children[0].textContent,
			);
			expect(
				notice.messages[notice.messages.length - 1].children[1],
			).toBe(initial.children[1]);
			initial.children[1].click!();
			await expect(pending).resolves.toBe(true);
			expect(jest.getTimerCount()).toBe(0);
			progress.close();
		} finally {
			jest.useRealTimers();
		}
	});
	it("rejects a late retry after sleep even before timers resume", async () => {
		jest.useFakeTimers();
		try {
			const progress = createLocalTaskProgress("summary");
			const notice = (
				Notice as unknown as { instances: MockNoticeInstance[] }
			).instances[0];
			const pending = progress.requestRetry!();
			jest.setSystemTime(Date.now() + 31000);
			notice.messages[notice.messages.length - 1].children[1].click!();
			await expect(pending).resolves.toBe(false);
			expect(jest.getTimerCount()).toBe(0);
			progress.close();
		} finally {
			jest.useRealTimers();
		}
	});
	it("shows the submission phase and warns on stopping before the first poll", () => {
		const state = createSurface();
		const progress = new LocalTaskProgressController(
			"summary",
			state.surface,
		);
		progress.submitting();
		progress.cancel();
		progress.submitting();
		expect(state.messages).toEqual([
			"DeepSeek summary: submitting task…",
			"DeepSeek summary: stopping local wait; the backend task may continue.",
		]);
	});
	it("shows download without claiming the note is complete", () => {
		const state = createSurface();
		const progress = new LocalTaskProgressController(
			"summary",
			state.surface,
		);
		progress.update({
			taskId: "private",
			status: "completed",
			progress: 100,
		});
		expect(state.messages).toEqual(["DeepSeek summary: reading result…"]);
	});
	it.each(["Retry read", "Stop waiting", "close", "expire"])(
		"settles the recovery prompt once on %s",
		async (action) => {
			jest.useFakeTimers();
			try {
				const progress = createLocalTaskProgress("summary");
				const notice = (
					Notice as unknown as { instances: MockNoticeInstance[] }
				).instances[0];
				const pending = progress.requestRetry!();
				const buttons =
					notice.messages[notice.messages.length - 1].children;
				const retry = buttons.find(
					(child) => child.textContent === "Retry read",
				)!;
				expect(retry).toBeDefined();
				if (action === "close") progress.close();
				else if (action === "expire") jest.advanceTimersByTime(30000);
				else
					buttons.find((child) => child.textContent === action)!
						.click!();
				retry.click!();
				await expect(pending).resolves.toBe(action === "Retry read");
				expect(jest.getTimerCount()).toBe(0);
				progress.close();
			} finally {
				jest.useRealTimers();
			}
		},
	);

	it("renders a persistent cancel button and rewires it after updates", () => {
		const progress = createLocalTaskProgress("transcription");
		const notice = (
			Notice as unknown as { instances: MockNoticeInstance[] }
		).instances[0];
		let fragment = notice.messages[notice.messages.length - 1];
		expect(fragment.children[0].textContent).toBe(
			"Local transcription: checking local service…",
		);
		expect(fragment.children[1]).toMatchObject({
			type: "button",
			textContent: "Stop waiting",
			disabled: false,
		});

		progress.update({
			taskId: "t-1",
			status: "processing",
			progress: 12,
		});
		fragment = notice.messages[notice.messages.length - 1];
		expect(fragment.children[0].textContent).toBe(
			"Local transcription: processing (12%).",
		);
		fragment.children[1].click?.();
		expect(progress.isCancelled()).toBe(true);
		fragment = notice.messages[notice.messages.length - 1];
		expect(fragment.children[1].disabled).toBe(true);
		expect(fragment.children[0].textContent).toContain(
			"backend task may continue",
		);

		progress.close();
		expect(notice.hide).toHaveBeenCalledTimes(1);
	});

	it("mirrors bounded progress to a shared status tracker", () => {
		const state = createStatusSurface();
		const tracker = new LocalTaskStatusTracker(state.surface);
		const createProgress = createTrackedLocalTaskProgressFactory(tracker);
		const progress = createProgress("summary");

		expect(state.messages).toEqual([
			"DeepSeek summary: checking local service…",
		]);
		expect(state.visibility).toEqual([true]);

		progress.update({
			taskId: "secret-task-id",
			status: "processing",
			progress: 54,
			progressMessage: "token=secret",
		});
		expect(state.messages[state.messages.length - 1]).toBe(
			"DeepSeek summary: processing (54%).",
		);
		expect(state.messages.join(" ")).not.toContain("secret");

		progress.close();
		expect(state.visibility).toEqual([true, false]);
	});
});

describe("LocalTaskStatusTracker", () => {
	it("summarizes concurrent tasks without letting an older close hide a newer task", () => {
		const state = createStatusSurface();
		const tracker = new LocalTaskStatusTracker(state.surface);
		const transcription = tracker.open("Local transcription started…");
		const summary = tracker.open("DeepSeek summary started…");

		expect(state.messages).toEqual([
			"Local transcription started…",
			"Video2Knowledge: 2 local tasks running.",
		]);

		transcription.hide();
		expect(state.messages[state.messages.length - 1]).toBe(
			"DeepSeek summary started…",
		);
		expect(state.visibility[state.visibility.length - 1]).toBe(true);

		summary.setMessage("DeepSeek summary: finalizing result.");
		expect(state.messages[state.messages.length - 1]).toBe(
			"DeepSeek summary: finalizing result.",
		);

		summary.hide();
		expect(state.visibility[state.visibility.length - 1]).toBe(false);
	});

	it("ignores updates and duplicate closes from completed task handles", () => {
		const state = createStatusSurface();
		const tracker = new LocalTaskStatusTracker(state.surface);
		const task = tracker.open("Local transcription started…");

		task.hide();
		task.setMessage("must not reappear");
		task.hide();

		expect(state.messages).toEqual(["Local transcription started…"]);
		expect(state.visibility).toEqual([true, false]);
	});
});
