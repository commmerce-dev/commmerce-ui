// Review batch 2: keyboard reach of the account menu's rows (R28) and arrow keys in a menu with nothing to choose (R46).
import { describe, it, expect } from 'vitest';
import { userEvent } from 'vitest/browser';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';
import type { CmActionMenu } from '../src/index.js';

const deep = () => { let a: Element | null = document.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return a; };
const settle = async (m: CmActionMenu) => { await m.updateComplete; await new Promise((r) => setTimeout(r, 0)); await m.updateComplete; };

describe('R28: cm-account-menu profile and business links are menu items', () => {
  async function mount(attrs = 'profile-href="/me" org-name="Bangalore" org-href="/org"') {
    document.body.innerHTML = `<cm-account-menu name="Asha K" ${attrs}><cm-menu-item>Settings</cm-menu-item><cm-menu-item>Log out</cm-menu-item></cm-account-menu>`;
    const m = document.querySelector('cm-account-menu') as CmActionMenu;
    await m.updateComplete;
    m.show();
    await settle(m);
    return m;
  }

  it('puts the linked rows inside the menu, as menuitems', async () => {
    const m = await mount();
    const menu = m.shadowRoot!.querySelector('[role="menu"]')!;
    const links = [...menu.querySelectorAll('a[role="menuitem"]')].map((a) => a.getAttribute('href'));
    expect(links).toEqual(['/me', '/org']);
  });

  it('reaches profile and business by arrow keys, Home and End, in DOM order', async () => {
    const m = await mount();
    expect(deep()?.textContent).toContain('Settings');
    await userEvent.keyboard('{ArrowUp}');
    expect(deep()?.getAttribute('href')).toBe('/org');
    await userEvent.keyboard('{ArrowUp}');
    expect(deep()?.getAttribute('href')).toBe('/me');
    await userEvent.keyboard('{ArrowDown}{ArrowDown}');
    await settle(m);
    expect(deep()?.textContent).toContain('Settings');
    await userEvent.keyboard('{End}');
    await settle(m);
    expect(deep()?.textContent).toContain('Log out');
    await userEvent.keyboard('{ArrowDown}');
    expect(deep()?.getAttribute('href')).toBe('/me'); // wraps round to the first stop
    await userEvent.keyboard('{Home}');
    expect(deep()?.getAttribute('href')).toBe('/me');
    expect(m.open).toBe(true);
  });

  it('a row without a link is not a stop', async () => {
    const m = await mount('org-name="Bangalore"');
    expect(m.shadowRoot!.querySelectorAll('[data-head]').length).toBe(0);
    await userEvent.keyboard('{ArrowUp}');
    await settle(m);
    expect(deep()?.textContent).toContain('Log out');
  });
});

describe('R46: arrow keys in a menu with no enabled choice', () => {
  it('leave the highlight at -1, not undefined, and do not throw', async () => {
    document.body.innerHTML = `<cm-action-menu highlight-on-open="keyboard"><cm-menu-item disabled>Archive</cm-menu-item></cm-action-menu>`;
    const m = document.querySelector('cm-action-menu') as CmActionMenu;
    await m.updateComplete;
    m.show();
    await settle(m);
    const menu = m.shadowRoot!.querySelector<HTMLElement>('[role="menu"]')!;
    for (const key of ['ArrowDown', 'ArrowUp', 'Home', 'End']) {
      menu.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, composed: true, cancelable: true }));
      await settle(m);
      expect(m._active).toBe(-1);
    }
    expect(m.open).toBe(true);
  });
});
