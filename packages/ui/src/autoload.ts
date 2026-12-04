/**
 * The hosted loader, published as `commmerce-ui.js` next to `cdn.js` (since 1.27). It registers the everyday
 * components with the page and loads every other component the first time the page uses its tag, so a screen
 * downloads only what it shows. `cdn.js` still registers everything at once.
 *
 * Elements in the document are found by themselves: those already in the page, and any added later (by a framework,
 * `innerHTML` or `appendChild`). Elements inside your own shadow roots aren't visible from the document: call
 * `discover(shadowRoot)` after rendering, or `load('cm-calendar')` up front.
 *
 * Before calling a method on an on-demand component, wait until it is registered:
 * `await customElements.whenDefined('cm-calendar')` (or `await load('cm-calendar')`).
 */
import { lazyComponents } from './autoload-map.js';

const pending = new Map<string, Promise<void>>();

/**
 * Loads and registers the components with these tags (any not loaded yet). Resolves once they are all defined.
 * Tags that aren't Commmerce UI components are ignored.
 */
export function load(...tags: string[]): Promise<void> {
  return Promise.all(tags.map((raw) => {
    const tag = raw.toLowerCase();
    if (customElements.get(tag)) return undefined;
    const importer = lazyComponents[tag];
    if (!importer) return undefined;
    let p = pending.get(tag);
    if (!p) {
      p = importer().then(() => undefined, (err: unknown) => {
        pending.delete(tag); // a failed download (offline, say) is retried the next time the tag shows up
        console.error(`Commmerce UI: couldn't load <${tag}>.`, err);
        throw err;
      });
      pending.set(tag, p);
    }
    return p;
  })).then(() => undefined);
}

/**
 * Loads every on-demand component used inside `root` (and `root` itself): the document, an element or a shadow root.
 * The document is watched for you; call this for content inside your own shadow roots. Never rejects.
 */
export function discover(root: ParentNode = document): Promise<void> {
  const tags = new Set<string>();
  const add = (el: Element) => { if (el.localName.startsWith('cm-') && !customElements.get(el.localName)) tags.add(el.localName); };
  if (root instanceof Element) add(root);
  root.querySelectorAll(':not(:defined)').forEach(add);
  return load(...tags).catch(() => undefined);
}

function watch() {
  discover(document);
  new MutationObserver((records) => {
    for (const r of records) {
      for (const n of r.addedNodes) if (n.nodeType === Node.ELEMENT_NODE) discover(n as Element);
    }
  }).observe(document.documentElement, { childList: true, subtree: true });
}

if (typeof document !== 'undefined' && typeof MutationObserver !== 'undefined') watch();

// Core components (registered by importing the map above) and the light helpers that go with them.
export { CmButton } from './components/button.js';
export { CmButtonGroup } from './components/button-group.js';
export { CmActionMenu } from './components/action-menu.js';
export { CmMenuItem } from './components/menu-item.js';
export { CmTextField } from './components/text-field.js';
export { CmCheckbox } from './components/checkbox.js';
export { CmRadio, CmRadioGroup } from './components/radio.js';
export { CmToggle } from './components/toggle.js';
export { CmSelect } from './components/select.js';
export { CmSearch } from './components/search.js';
export { CmPage } from './components/page.js';
export { CmPageHeader } from './components/page-header.js';
export { CmLayout, CmLayoutSection } from './components/layout.js';
export { CmStack } from './components/stack.js';
export { CmCard } from './components/card.js';
export { CmBadge } from './components/badge.js';
export { CmBanner } from './components/banner.js';
export { CmIcon, directionalIcons } from './components/icon.js';
export { CmSpinner } from './components/spinner.js';
export { CmSkeleton } from './components/skeleton.js';
export { CmEmptyState } from './components/empty-state.js';
export { CmTooltip } from './components/tooltip.js';
export { CmModal } from './components/modal.js';
export { CmToast, CmToastRegion, showToast, undoable } from './components/toast.js';
export { CmSidePanel } from './components/side-panel.js';
export { CmResourceList, CmResourceItem } from './components/resource-list.js';
export { CmStatusTabs } from './components/status-tabs.js';
export { matchesShortcut, shortcutKeys, isApplePlatform } from './shortcut.js';
export { announce, trapFocus, rovingFocus, firstFocusable, typeaheadMatch, TypeaheadBuffer } from './a11y.js';
export {
  configure, setStrings, resetStrings, getDefaultStrings, defineStrings, translate, formatMessage, formatNumber, formatDate,
  pluralCategory, localeFor, CmLocalizedElement,
} from './localize.js';
