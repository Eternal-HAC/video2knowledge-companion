export function parseTimestampInterval(value: unknown): number | null {
	if (typeof value === "string" && /^\d+$/.test(value.trim())) {
		value = Number(value);
	}
	return typeof value === "number" && Number.isSafeInteger(value) && value > 0
		? value
		: null;
}
