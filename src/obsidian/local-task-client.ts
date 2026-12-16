import { Video2KnowledgeClient } from "src/video2knowledge/client";
import type { SummaryRunnerClient } from "src/video2knowledge/summary-runner";
import type { TranscriptionRunnerClient } from "src/video2knowledge/transcription-runner";
import {
	Video2KnowledgeClientError,
	type Video2KnowledgeTransport,
} from "src/video2knowledge/types";

import { obsidianVideo2KnowledgeTransport } from "./video2knowledge-transport";

export class UnconfirmedSubmissionError extends Error {
	constructor() {
		super(
			"Task submission could not be confirmed. Check the local service before submitting again.",
		);
	}
}

function isTransient(error: unknown): boolean {
	if (!(error instanceof Video2KnowledgeClientError)) return false;
	if (error.kind === "transport-error") return true;
	const status = error.status;
	return (
		error.kind === "http-error" &&
		status !== undefined &&
		(status === 408 || status === 429 || (status >= 500 && status <= 599))
	);
}

// One instance per command. Only reads of an acknowledged task can be repeated.
export function createLocalTaskClient(
	baseUrl: string,
	requestRetry: () => Promise<boolean>,
	isCancelled: () => boolean,
	transport: Video2KnowledgeTransport = obsidianVideo2KnowledgeTransport,
	onSubmitting?: () => void,
): SummaryRunnerClient & TranscriptionRunnerClient {
	const client = new Video2KnowledgeClient({ baseUrl, transport });
	let offered = false;
	async function read<T>(operation: () => Promise<T>): Promise<T> {
		try {
			return await operation();
		} catch (error) {
			if (offered || !isTransient(error) || isCancelled()) throw error;
			offered = true;
			if (!(await requestRetry()) || isCancelled()) throw error;
			return operation();
		}
	}
	async function submit<T>(request: () => Promise<T>): Promise<T> {
		onSubmitting?.();
		try {
			return await request();
		} catch (error) {
			if (
				isTransient(error) ||
				(error instanceof Video2KnowledgeClientError &&
					(error.kind === "invalid-json" ||
						error.kind === "protocol-error"))
			)
				throw new UnconfirmedSubmissionError();
			throw error;
		}
	}
	return {
		health: () => client.health(),
		startSummary: (request) => submit(() => client.startSummary(request)),
		startTranscription: (request) =>
			submit(() => client.startTranscription(request)),
		getTask: (id) => read(() => client.getTask(id)),
		getMarkdownTranscript: (id) =>
			read(() => client.getMarkdownTranscript(id)),
		getMarkdownSummary: (id) => read(() => client.getMarkdownSummary(id)),
	};
}
