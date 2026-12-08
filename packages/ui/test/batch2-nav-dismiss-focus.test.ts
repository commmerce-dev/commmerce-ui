// Review batch 2, R47: dismissing a banner, offer bar or setup guide from the keyboard keeps focus nearby.
import { describe, it, expect } from 'vitest';
import { userEvent } from 'vitest/browser';
import '../src/index.js';

const deep = () => { let a: Element | null = document.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return a; };
type El = HTMLElement & { updateComplete: Promise<unknown> };
/**
 * Reaches `target` the way a keyboard user does, with Tab from `from` (or from the top of the page), so it has keyboard
 * focus (:focus-visible) in every engine. Focusing it from script after a mouse click (the P8 tests click first) is not
 * keyboard focus, and only Chromium turns it into keyboard focus at the next key press.
 */
const tabTo = async (target: HTMLElement, from?: HTMLElement) => {
  if (from) from.focus();
  else (document.activeElement as HTMLElement | null)?.blur();
  for (let i = 0; i < 10 && deep() !== target; i++) await userEvent.tab();
  expect(deep()).toBe(target);
  expect(target.matches(':focus-visible')).toBe(true);
};

const CASES = [
  ['cm-banner', '<cm-banner dismissible heading="Heads up">Text</cm-banner>', '.close'],
  ['cm-flash-offer-bar', '<cm-flash-offer-bar dismissible>Sale</cm-flash-offer-bar>', '.close'],
  ['cm-setup-guide', '<cm-setup-guide dismissible heading="Set up"></cm-setup-guide>', '[part="dismiss"]'],
] as const;

describe('R47: focus after dismiss', () => {
  for (const [tag, markup, sel] of CASES) {
    it(`${tag}: focus moves to the next focusable element`, async () => {
      document.body.innerHTML = `<button id="before">before</button>${markup}<p>text</p><cm-button id="next">Next</cm-button>`;
      const el = document.querySelector(tag) as El;
      await el.updateComplete;
      await (document.getElementById('next') as El).updateComplete;
      (el.shadowRoot!.querySelector(sel) as HTMLElement).focus();
      await userEvent.keyboard('{Enter}');
      expect(el.hidden).toBe(true);
      expect(deep()?.closest('button')?.getRootNode()).toBe(document.getElementById('next')!.shadowRoot);
    });

    it(`${tag}: falls back to the element before it when nothing follows`, async () => {
      document.body.innerHTML = `<button id="before">before</button>${markup}`;
      const el = document.querySelector(tag) as El;
      await el.updateComplete;
      (el.shadowRoot!.querySelector(sel) as HTMLElement).focus();
      await userEvent.keyboard('{Enter}');
      expect(deep()).toBe(document.getElementById('before'));
    });
  }

  it('a cancelled dismiss leaves focus on the close button', async () => {
    document.body.innerHTML = `<cm-banner dismissible>Text</cm-banner><button id="next">n</button>`;
    const el = document.querySelector('cm-banner') as El;
    await el.updateComplete;
    el.addEventListener('cm-dismiss', (e) => e.preventDefault());
    const close = el.shadowRoot!.querySelector('.close') as HTMLElement;
    close.focus(); close.click();
    expect(el.hidden).toBe(false);
    expect(deep()).toBe(close);
  });

  it('a pointer dismiss without focus inside does not move focus', async () => {
    document.body.innerHTML = `<input id="field"><cm-banner dismissible>Text</cm-banner><button id="next">n</button>`;
    const el = document.querySelector('cm-banner') as El;
    await el.updateComplete;
    document.getElementById('field')!.focus();
    (el.shadowRoot!.querySelector('.close') as HTMLElement).click();
    expect(deep()).toBe(document.getElementById('field'));
  });
});

// P8: a mouse click (or a touch tap) on the close button focuses it without :focus-visible. Focus is then left alone:
// moving it scrolled a long page to a far link, or raised a phone's keyboard for the next text field.
describe('P8: a pointer dismiss does not move focus or scroll', () => {
  for (const [tag, markup, sel] of CASES) {
    it(`${tag}: a real mouse click on close leaves the page where it was`, async () => {
      document.body.innerHTML = `${markup}<div style="height:3000px"></div><a id="far" href="#x">far link</a><input id="field">`;
      const el = document.querySelector(tag) as El;
      await el.updateComplete;
      window.scrollTo(0, 0);
      await userEvent.click(el.shadowRoot!.querySelector(sel) as HTMLElement);
      expect(el.hidden).toBe(true);
      expect(window.scrollY).toBe(0);
      expect(deep()).not.toBe(document.getElementById('far'));
      expect(deep()).not.toBe(document.getElementById('field'));
    });

    // P52: the keyboard dismiss put focus on a link 3,000px down without scrolling, so the focus ring was off screen.
    it(`${tag}: keyboard dismiss prefers the nearest control on screen, and does not scroll for it (P52)`, async () => {
      document.body.innerHTML = `<button id="near">Near</button>${markup}<div style="height:3000px"></div><a id="far" href="#x">far link</a>`;
      const el = document.querySelector(tag) as El;
      await el.updateComplete;
      window.scrollTo(0, 0);
      await tabTo(el.shadowRoot!.querySelector(sel) as HTMLElement, document.getElementById('near')!);
      expect(window.scrollY).toBe(0);
      await userEvent.keyboard('{Enter}');
      expect(deep()).toBe(document.getElementById('near'));
      expect(window.scrollY).toBe(0);
    });

    it(`${tag}: with nothing on screen, keyboard dismiss moves focus to the next control and scrolls it into view (P52)`, async () => {
      document.body.innerHTML = `${markup}<div style="height:3000px"></div><a id="far" href="#x">far link</a>`;
      const el = document.querySelector(tag) as El;
      await el.updateComplete;
      window.scrollTo(0, 0);
      await tabTo(el.shadowRoot!.querySelector(sel) as HTMLElement);
      await userEvent.keyboard('{Enter}');
      const far = document.getElementById('far')!;
      expect(deep()).toBe(far);
      const r = far.getBoundingClientRect();
      expect(r.top).toBeGreaterThanOrEqual(0);
      expect(r.bottom).toBeLessThanOrEqual(innerHeight);
    });
  }
});

describe('R47: smaller nav a11y items', () => {
  it('a slotted action-menu trigger gets no aria-controls pointing into the shadow root', async () => {
    document.body.innerHTML = `<cm-action-menu><button slot="trigger">Open</button><cm-menu-item>One</cm-menu-item></cm-action-menu>`;
    const m = document.querySelector('cm-action-menu') as El & { open: boolean };
    await m.updateComplete;
    const t = m.querySelector('button')!;
    expect(t.getAttribute('aria-haspopup')).toBe('menu');
    expect(t.hasAttribute('aria-controls')).toBe(false);
    m.open = true; await m.updateComplete;
    expect(t.getAttribute('aria-expanded')).toBe('true');
    expect(t.hasAttribute('aria-controls')).toBe(false);
  });

  it('the tooltip reduced-motion rule beats the open transition', () => {
    const css = (customElements.get('cm-tooltip') as unknown as { styles: Array<{ cssText: string }> }).styles.map((s) => s.cssText).join('\n');
    expect(css).toMatch(/prefers-reduced-motion: reduce\)\s*\{\s*:host\(\[open\]\) \.tip \{ transition: none; \}/);
  });
});
