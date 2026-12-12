import { createRunGuard } from "./run-guard";
import {
	TranscriptionRunError,
	type MarkdownTranscript,
	type StartTranscriptionRequest,
	type StartTranscriptionResponse,
	type TranscriptionTask,
	type Video2KnowledgeHealth,
} from "./types";

export interface TranscriptionRunnerClient {
	health(): Promise<Video2KnowledgeHealth>;
	startTranscription(
		request: StartTranscriptionRequest,
	): Promise<StartTranscriptionResponse>;
	getTask(taskId: string): Promise<TranscriptionTask>;
	getMarkdownTranscript(taskId: string): Promise<MarkdownTranscript>;
}

export interface TranscriptionRunnerDependencies {
	client: TranscriptionRunnerClient;
	wait?: (ms: number) => Promise<void>;
	now?: () => number;
}

export interface TranscriptionRunnerOptions {
	pollIntervalMs?: number;
	timeoutMs?: number;
	isCancelled?: () => boolean;
	onProgress?: (task: TranscriptionTask) => void;
}

export const DEFAULT_POLL_INTERVAL_MS = 2000;
export const DEFAULT_TIMEOUT_MS = 30 * 60 * 1000;

const CANCELLED_MESSAGE =
	"Transcription run was cancelled locally and no backend cancellation was sent.";
const FAILED_MESSAGE = "The transcription task failed.";
const TIMEOUT_MESSAGE = "The transcription run exceeded its time budget.";

export class TranscriptionRunner {
	private readonly client: TranscriptionRunnerClient;
	private readonly wait?: (ms: number) => Promise<void>;
	private readonly now: () => number;

	constructor(dependencies: TranscriptionRunnerDependencies) {
		this.client = dependencies.client;
		this.wait = dependencies.wait;
		this.now = dependencies.now ?? (() => Date.now());
	}

	async run(
		request: StartTranscriptionRequest,
		options: TranscriptionRunnerOptions = {},
	): Promise<MarkdownTranscript> {
		const pollIntervalMs =
			options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;
		const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
		requirePositiveFinite(pollIntervalMs, "pollIntervalMs");
		requirePositiveFinite(timeoutMs, "timeoutMs");

		const guard = createRunGuard({
			timeoutMs,
			now: this.now,
			wait: this.wait,
			isCancelled: options.isCancelled,
			cancelledError,
			timeoutError,
		});
		await guard.watch(() => this.client.health());
		const { taskId } = await guard.watch(() =>
			this.client.startTranscription(request),
		);

		while (true) {
			const task = await guard.watch(
				() => this.client.getTask(taskId),
				taskId,
			);
			guard.check(taskId);
			options.onProgress?.(task);

			if (task.status === "completed") {
				const markdown = await guard.watch(
					() => this.client.getMarkdownTranscript(taskId),
					taskId,
				);
				guard.check(taskId);
				return markdown;
			}
			if (task.status === "failed") throw failedError(taskId);
			if (task.status === "cancelled") throw cancelledError(taskId);

			await guard.pause(pollIntervalMs, taskId);
		}
	}
}

function requirePositiveFinite(value: number, field: string): void {
	if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
		throw new TranscriptionRunError(
			"invalid-options",
			field + " must be a finite number greater than 0.",
		);
	}
}

function cancelledError(taskId?: string): TranscriptionRunError {
	return new TranscriptionRunError("cancelled", CANCELLED_MESSAGE, taskId);
}

function failedError(taskId?: string): TranscriptionRunError {
	return new TranscriptionRunError("failed", FAILED_MESSAGE, taskId);
}

function timeoutError(taskId?: string): TranscriptionRunError {
	return new TranscriptionRunError("timeout", TIMEOUT_MESSAGE, taskId);
}
