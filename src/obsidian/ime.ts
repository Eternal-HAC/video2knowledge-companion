// A final IME Enter can arrive after compositionend with isComposing false.
// https://developer.mozilla.org/en-US/docs/Web/API/Element/keydown_event
export function isImeKey(event: KeyboardEvent): boolean {
	return event.isComposing || event.keyCode === 229;
}
