import {
	createLocalTaskClient,
	UnconfirmedSubmissionError,
} from "src/obsidian/local-task-client";
import { SummaryRunner } from "src/video2knowledge/summary-runner";
import { TranscriptionRunner } from "src/video2knowledge/transcription-runner";
import type {
	TransportRequest,
	TransportResponse,
} from "src/video2knowledge/types";

const videoUrl = "https://youtu.be/dQw4w9WgXcQ";
const health = {
	status: 200,
	text: JSON.stringify({
		service: "VideoToNo",
		status: "ok",
		version: "1.4.2",
	}),
};
const start = { status: 200, text: JSON.stringify({ task_id: "abc" }) };
const completed = {
	status: 200,
	text: JSON.stringify({ task_id: "abc", status: "completed" }),
};
const unavailable = { status: 503, text: "secret" };

function fixture(
	steps: (TransportResponse | Error)[],
	confirm = async () => true,
) {
	const retry = jest.fn(confirm);
	const onSubmitting = jest.fn();
	let cancelled = false;
	const calls: TransportRequest[] = [];
	const client = createLocalTaskClient(
		"http://127.0.0.1:8000",
		retry,
		() => cancelled,
		{
			async request(input) {
				if (input.method === "POST")
					expect(onSubmitting).toHaveBeenCalledTimes(1);
				calls.push(input);
				const step = steps.shift();
				if (step instanceof Error) throw step;
				if (!step) throw new Error("unexpected");
				return step;
			},
		},
		onSubmitting,
	);
	return {
		onSubmitting,
		client,
		calls,
		retry,
		stop: () => {
			cancelled = true;
		},
	};
}

describe("local task recovery", () => {
	it.each(["poll", "download"])(
		"retries the same summary %s only after confirmation",
		async (phase) => {
			const { client, calls, retry } = fixture([
				health,
				start,
				...(phase === "poll"
					? [unavailable, completed]
					: [completed, new Error("disconnected")]),
				{ status: 200, text: "Summary" },
			]);
			const result = await new SummaryRunner({ client }).run({
				videoUrl,
			});
			expect(result.text).toBe("Summary");
			expect(retry).toHaveBeenCalledTimes(1);
			expect(calls.map((r) => r.method)).toEqual([
				"GET",
				"POST",
				"GET",
				"GET",
				"GET",
			]);
			const i = phase === "poll" ? 2 : 3;
			expect(calls[i + 1]).toEqual(calls[i]);
		},
	);
	it("can recover a transcript download without creating a second task", async () => {
		const { client, calls, retry } = fixture([
			health,
			start,
			completed,
			unavailable,
			{
				status: 200,
				text: JSON.stringify({
					task_id: "abc",
					title: "video",
					format: "markdown",
					text: "Text",
				}),
			},
		]);
		const result = await new TranscriptionRunner({ client }).run({
			videoUrl,
		});
		expect(result.text).toBe("Text");
		expect(retry).toHaveBeenCalledTimes(1);
		expect(calls.filter((r) => r.method === "POST")).toHaveLength(1);
		expect(calls[3]).toEqual(calls[4]);
	});
	it.each([
		unavailable,
		new Error("private"),
		{ status: 200, text: "bad JSON" },
	])("never retries ambiguous submissions", async (failure) => {
		const { client, calls, retry } = fixture([health, failure]);
		await expect(
			new SummaryRunner({ client }).run({ videoUrl }),
		).rejects.toBeInstanceOf(UnconfirmedSubmissionError);
		expect(calls.map((r) => r.method)).toEqual(["GET", "POST"]);
		expect(retry).not.toHaveBeenCalled();
	});
	it("never offers a second retry in the same run", async () => {
		const { client, calls, retry } = fixture([
			health,
			start,
			unavailable,
			completed,
			unavailable,
		]);
		await expect(
			new SummaryRunner({ client }).run({ videoUrl }),
		).rejects.toMatchObject({ kind: "http-error" });
		expect(retry).toHaveBeenCalledTimes(1);
		expect(calls).toHaveLength(5);
	});
	it.each([
		{ status: 400, text: "private" },
		{ status: 200, text: "{}" },
	])(
		"does not offer recovery on permanent or invalid responses",
		async (failure) => {
			const { client, calls, retry } = fixture([failure]);
			await expect(client.getTask("abc")).rejects.toBeInstanceOf(Error);
			expect(calls).toHaveLength(1);
			expect(retry).not.toHaveBeenCalled();
		},
	);
	it("rechecks the target after confirmation", async () => {
		const { client, calls, stop } = fixture([unavailable], async () => {
			stop();
			return true;
		});
		await expect(client.getTask("abc")).rejects.toMatchObject({
			kind: "http-error",
		});
		expect(calls).toHaveLength(1);
	});
});

it("does not signal submission during health checks, even if health fails", async () => {
	const { client, onSubmitting } = fixture([health, unavailable]);
	await client.health();
	await expect(client.health()).rejects.toBeInstanceOf(Error);
	expect(onSubmitting).not.toHaveBeenCalled();
});
