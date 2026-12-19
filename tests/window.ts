// Obsidian's main window owns the timers even while a pop-out is active.
// The Node test environment uses the same global for Jest's fake clock.
Object.defineProperty(globalThis, "window", {
	value: globalThis,
	configurable: true,
});
