import {
	SummaryRunner,
	type SummaryRunnerClient,
} from "src/video2knowledge/summary-runner";
import {
	SummaryRunError,
	Video2KnowledgeClientError,
	type MarkdownSummary,
	type StartSummaryRequest,
	type TranscriptionTask,
} from "src/video2knowledge/types";

const REQUEST: StartSummaryRequest = {
	videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
};

const SUMMARY: MarkdownSummary = {
	taskId: "t-1",
	format: "markdown",
	text: "# Summary\n\nBody",
};

function task(status: TranscriptionTask["status"]): TranscriptionTask {
	return { taskId: "t-1", status };
}

function createClient(statuses: TranscriptionTask[]) {
	const calls: string[] = [];
	const queue = [...statuses];
	const client: SummaryRunnerClient = {
		async health() {
			calls.push("health");
			return { status: "ok", service: "VideoToNo", version: "1.4.2" };
		},
		async startSummary(request) {
			calls.push("start:" + request.videoUrl);
			return { taskId: "t-1", reusedTaskId: null };
		},
		async getTask(taskId) {
			calls.push("task:" + taskId);
			const next = queue.shift();
			if (!next) throw new Error("unexpected getTask");
			return next;
		},
		async getMarkdownSummary(taskId) {
			calls.push("summary:" + taskId);
			return SUMMARY;
		},
	};
	return { client, calls };
}

async function captureError(promise: Promise<unknown>): Promise<unknown> {
	try {
		await promise;
	} catch (error) {
		return error;
	}
	throw new Error("expected rejection");
}

describe("SummaryRunner", () => {
	const steps = [
		"health",
		"start:" + REQUEST.videoUrl,
		"task:t-1",
		"progress",
		"summary:t-1",
	];
	describe.each(["cancelled", "timeout"] as const)("local %s", (kind) => {
		it.each(steps)("stops immediately after %s", async (step) => {
			const { client, calls } = createClient([task("completed")]);
			const runner = new SummaryRunner({
				client,
				now: () =>
					kind === "timeout" && calls.includes(step) ? 100 : 0,
			});
			const error = await captureError(
				runner.run(REQUEST, {
					timeoutMs: 100,
					isCancelled: () =>
						kind === "cancelled" && calls.includes(step),
					onProgress: () => calls.push("progress"),
				}),
			);
			expect(error).toBeInstanceOf(SummaryRunError);
			expect(error).toMatchObject({
				kind,
				taskId: step === "health" ? undefined : "t-1",
			});
			expect(calls).toEqual(steps.slice(0, steps.indexOf(step) + 1));
		});
	});

	describe("pending calls", () => {
		beforeEach(() => {
			jest.useFakeTimers();
		});
		afterEach(() => {
			jest.useRealTimers();
		});

		it.each([
			["health", "cancelled"],
			["startSummary", "cancelled"],
			["getTask", "cancelled"],
			["getTask", "timeout"],
			["getMarkdownSummary", "cancelled"],
			["getMarkdownSummary", "timeout"],
		] as const)(
			"ignores a late %s response when locally %s",
			async (stage, kind) => {
				const { client, calls } = createClient([task("completed")]);
				let finish!: () => void;
				const gate = new Promise<void>((resolve) => {
					finish = resolve;
				});
				const responses = {
					health: () =>
						gate.then(() => ({
							status: "ok" as const,
							service: "VideoToNo",
							version: "1.4.2",
						})),
					startSummary: () =>
						gate.then(() => ({
							taskId: "t-1",
							reusedTaskId: null,
						})),
					getTask: () => gate.then(() => task("completed")),
					getMarkdownSummary: () => gate.then(() => SUMMARY),
				};
				const stuck = jest
					.spyOn(client, stage)
					.mockReturnValue(responses[stage]());
				let stopped = false;
				const wait = jest.fn(async () => {});
				const runner = new SummaryRunner({
					client,
					wait,
					now: () => 0,
				});
				const received = jest.fn();
				const rejected = jest.fn();
				void runner
					.run(REQUEST, {
						timeoutMs: 1000,
						isCancelled: () => stopped,
						onProgress: () => calls.push("progress"),
					})
					.then(received, rejected);
				await jest.advanceTimersByTimeAsync(0);
				expect(stuck).toHaveBeenCalledTimes(1);
				const beforeStop = [...calls];
				stopped = kind === "cancelled";
				await jest.advanceTimersByTimeAsync(stopped ? 500 : 1000);
				expect(rejected).toHaveBeenCalledWith(
					expect.objectContaining({
						kind,
						taskId:
							stage === "health" || stage === "startSummary"
								? undefined
								: "t-1",
					}),
				);
				expect(jest.getTimerCount()).toBe(0);
				finish();
				await jest.advanceTimersByTimeAsync(0);
				expect(received).not.toHaveBeenCalled();
				expect(stuck).toHaveBeenCalledTimes(1);
				expect(calls).toEqual(beforeStop);
				expect(wait).not.toHaveBeenCalled();
			},
		);

		it("charges health time to the deadline even if the clock goes backwards during start", async () => {
			const { client } = createClient([]);
			let now = 0;
			client.health = async () => {
				now = 80;
				return { status: "ok", service: "VideoToNo", version: "1.4.2" };
			};
			client.startSummary = async () => {
				now = 10;
				return { taskId: "t-1", reusedTaskId: null };
			};
			client.getTask = () => new Promise(() => {});
			const runner = new SummaryRunner({ client, now: () => now });
			const rejected = jest.fn();
			void runner.run(REQUEST, { timeoutMs: 100 }).catch(rejected);
			await jest.advanceTimersByTimeAsync(19);
			expect(rejected).not.toHaveBeenCalled();
			await jest.advanceTimersByTimeAsync(1);
			expect(rejected).toHaveBeenCalledWith(
				expect.objectContaining({ kind: "timeout", taskId: "t-1" }),
			);
			expect(jest.getTimerCount()).toBe(0);
		});

		it("propagates a throwing cancellation check while health is stuck", async () => {
			const { client } = createClient([]);
			client.health = () => new Promise(() => {});
			const failure = new Error("check failed");
			let fail = false;
			const rejected = jest.fn();
			const runner = new SummaryRunner({ client });
			void runner
				.run(REQUEST, {
					isCancelled: () => {
						if (fail) throw failure;
						return false;
					},
				})
				.catch(rejected);
			fail = true;
			await jest.advanceTimersByTimeAsync(500);
			expect(rejected).toHaveBeenCalledWith(failure);
			expect(jest.getTimerCount()).toBe(0);
		});

		it.each(["sync", "async", "success"])(
			"clears timers on %s settlement",
			async (mode) => {
				const { client } = createClient([task("completed")]);
				const failure = new Error("client failed");
				if (mode === "sync")
					client.health = () => {
						throw failure;
					};
				if (mode === "async")
					client.health = () => Promise.reject(failure);
				const runner = new SummaryRunner({ client });
				const result = runner.run(REQUEST, {
					isCancelled: () => false,
				});
				if (mode === "success")
					await expect(result).resolves.toBe(SUMMARY);
				else await expect(result).rejects.toBe(failure);
				expect(jest.getTimerCount()).toBe(0);
			},
		);
	});

	it("runs health, start, polling, and Markdown download in order", async () => {
		const { client, calls } = createClient([
			task("queued"),
			task("processing"),
			task("completed"),
		]);
		const progress: string[] = [];
		const runner = new SummaryRunner({
			client,
			wait: async () => {
				calls.push("wait");
			},
			now: () => 0,
		});
		await expect(
			runner.run(REQUEST, {
				pollIntervalMs: 1,
				timeoutMs: 100,
				onProgress: (current) => progress.push(current.status),
			}),
		).resolves.toBe(SUMMARY);
		expect(calls).toEqual([
			"health",
			"start:" + REQUEST.videoUrl,
			"task:t-1",
			"wait",
			"task:t-1",
			"wait",
			"task:t-1",
			"summary:t-1",
		]);
		expect(progress).toEqual(["queued", "processing", "completed"]);
	});

	it("stops before health when locally cancelled", async () => {
		const { client, calls } = createClient([task("completed")]);
		const runner = new SummaryRunner({ client, now: () => 0 });
		const error = await captureError(
			runner.run(REQUEST, { isCancelled: () => true }),
		);
		expect(error).toBeInstanceOf(SummaryRunError);
		expect((error as SummaryRunError).kind).toBe("cancelled");
		expect(calls).toEqual([]);
	});

	it.each(["failed", "cancelled"] as const)(
		"maps backend %s to a stable run error",
		async (status) => {
			const { client } = createClient([task(status)]);
			const runner = new SummaryRunner({ client, now: () => 0 });
			const error = await captureError(
				runner.run(REQUEST, { pollIntervalMs: 1, timeoutMs: 100 }),
			);
			expect(error).toBeInstanceOf(SummaryRunError);
			expect((error as SummaryRunError).kind).toBe(status);
			expect((error as SummaryRunError).taskId).toBe("t-1");
		},
	);

	it("times out with the backend task id", async () => {
		const { client } = createClient([task("processing")]);
		let now = 0;
		const runner = new SummaryRunner({
			client,
			wait: async () => {
				now = 100;
			},
			now: () => now,
		});
		const error = await captureError(
			runner.run(REQUEST, { pollIntervalMs: 1, timeoutMs: 100 }),
		);
		expect((error as SummaryRunError).kind).toBe("timeout");
		expect((error as SummaryRunError).taskId).toBe("t-1");
	});

	it.each([0, -1, NaN, Infinity])(
		"rejects invalid poll interval %p before calling the client",
		async (pollIntervalMs) => {
			const { client, calls } = createClient([task("completed")]);
			const runner = new SummaryRunner({ client, now: () => 0 });
			const error = await captureError(
				runner.run(REQUEST, { pollIntervalMs }),
			);
			expect((error as SummaryRunError).kind).toBe("invalid-options");
			expect(calls).toEqual([]);
		},
	);

	it("propagates client errors unchanged", async () => {
		const failure = new Video2KnowledgeClientError(
			"http-error",
			"safe failure",
			{ status: 500 },
		);
		const client: SummaryRunnerClient = {
			async health() {
				throw failure;
			},
			async startSummary() {
				throw new Error("unreachable");
			},
			async getTask() {
				throw new Error("unreachable");
			},
			async getMarkdownSummary() {
				throw new Error("unreachable");
			},
		};
		const runner = new SummaryRunner({ client, now: () => 0 });
		await expect(runner.run(REQUEST)).rejects.toBe(failure);
	});

	it("does not let a backwards clock extend the timeout", async () => {
		const { client, calls } = createClient([
			task("processing"),
			task("processing"),
			task("processing"),
		]);
		const times = [0, 20, 10, 30];
		let index = 0;
		const runner = new SummaryRunner({
			client,
			wait: async () => {},
			now: () => times[Math.min(index++, times.length - 1)],
		});
		const error = await captureError(
			runner.run(REQUEST, { pollIntervalMs: 1, timeoutMs: 30 }),
		);
		expect((error as SummaryRunError).kind).toBe("timeout");
		expect(
			calls.filter((call) => call === "task:t-1").length,
		).toBeGreaterThan(0);
	});
});
