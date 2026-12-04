// Runs before every test file (vitest setupFiles).
//
// Give the test frame keyboard focus at the start of each file. A real key press (userEvent.tab() and friends) on a
// slow machine can land after focus has left the frame, so focus ends up in the vitest page around it. Every later
// file then starts in a frame without focus, and in Firefox its .focus() calls, :focus-within and focus-driven UI
// (tooltips, toasts pausing, date picker grids) silently stop working. That was the Firefox CI flake (Dec 2026):
// reproduced on 2 CPUs after timeline.test.ts's Tab test, gone with this.
import { beforeAll } from 'vitest';

beforeAll(() => { window.focus(); });
