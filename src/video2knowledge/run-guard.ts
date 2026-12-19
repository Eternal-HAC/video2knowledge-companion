const STOP_CHECK_MS = 250;
const MAX_TIMER_MS = 2 ** 31 - 1;

interface RunGuardOptions {
	timeoutMs: number;
	now: () => number;
	wait?: (ms: number) => Promise<void>;
	isCancelled?: () => boolean;
	cancelledError: (taskId?: string) => Error;
	timeoutError: (taskId?: string) => Error;
}

export function createRunGuard(options: RunGuardOptions) {
	const { timeoutMs, now, wait, isCancelled, cancelledError, timeoutError } =
		options;
	let startedAt: number | undefined;
	let deadline = performance.now() + timeoutMs;

	function check(taskId?: string): number {
		const time = now();
		if (isCancelled?.()) throw cancelledError(taskId);

		// A clock jump may shorten the local deadline, but never extend it.
		const localTime = performance.now();
		if (Number.isFinite(time)) {
			startedAt ??= time;
			const remaining = timeoutMs - (time - startedAt);
			deadline = Math.min(deadline, localTime + remaining);
		}
		if (localTime >= deadline) throw timeoutError(taskId);
		return deadline - localTime;
	}

	async function watch<T>(
		operation: () => Promise<T>,
		taskId?: string,
	): Promise<T> {
		const remaining = check(taskId);
		let timer: number | undefined;
		let interrupted = false;
		try {
			return await new Promise<T>((resolve, reject) => {
				function schedule(ms: number) {
					const delay = Math.min(
						Math.ceil(ms),
						isCancelled ? STOP_CHECK_MS : MAX_TIMER_MS,
					);
					timer = window.setTimeout(() => {
						try {
							schedule(check(taskId));
						} catch (error: unknown) {
							interrupted = true;
							reject(
								error instanceof Error
									? error
									: new Error("Task monitoring failed."),
							);
						}
					}, delay);
				}

				schedule(remaining);
				operation().then(resolve, reject);
			});
		} catch (error: unknown) {
			if (!interrupted) check(taskId);
			throw error;
		} finally {
			window.clearTimeout(timer);
		}
	}

	async function pause(ms: number, taskId: string): Promise<void> {
		if (wait) return watch(() => wait(ms), taskId);

		let timer: number | undefined;
		try {
			await watch(
				() =>
					new Promise<void>((resolve) => {
						timer = window.setTimeout(resolve, ms);
					}),
				taskId,
			);
		} finally {
			window.clearTimeout(timer);
		}
	}

	return { check, watch, pause };
}
