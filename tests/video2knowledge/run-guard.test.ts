import { createRunGuard } from "src/video2knowledge/run-guard";

it("clears the watchdog and pause and never rejects with arbitrary thrown values", async () => {
	jest.useFakeTimers();
	try {
		let bad = false;
		const guard = createRunGuard({
			timeoutMs: 1000,
			now: Date.now,
			isCancelled: () => {
				if (bad) throw "private details";
				return false;
			},
			cancelledError: () => new Error("cancelled"),
			timeoutError: () => new Error("timeout"),
		});
		const pending = guard.pause(800, "test");
		bad = true;
		const result = expect(pending).rejects.toThrow(
			"Task monitoring failed.",
		);
		await jest.advanceTimersByTimeAsync(250);
		await result;
		expect(jest.getTimerCount()).toBe(0);
	} finally {
		jest.useRealTimers();
	}
});
