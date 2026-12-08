// Read by `cem analyze` (packages/ui build). The command line keeps the globs and --litelement.
//
// Lit gives every reactive property an attribute in the manifest, including internal state
// (`_query: { state: true }`). Those fields are not public API: without this plugin they showed up in the
// docs properties tables, in the CLI and MCP `get_component` output and in editor tooling.
// Hidden here, so every consumer of custom-elements.json gets the same public API:
// - fields named `_x` or `#x` (internal by our naming rule);
// - fields whose JSDoc has `@internal`;
// - inherited properties a subclass lists in its class JSDoc as `@hideprops a b c` (it ignores them, e.g.
//   cm-account-menu draws its own trigger, so cm-action-menu's `triggerLabel` does nothing there).
const underscored = (name) => typeof name === 'string' && (name.startsWith('_') || name.startsWith('#'));

export function hidePrivateApi() {
  const internal = new Map(); // class name -> Set of member names tagged @internal or listed in @hideprops
  const hidden = (cls, name) => underscored(name) || !!internal.get(cls)?.has(name);
  return {
    name: 'commmerce-hide-private-api',
    analyzePhase({ ts, node }) {
      if (!ts.isClassDeclaration(node) || !node.name) return;
      const names = new Set();
      for (const tag of ts.getJSDocTags(node)) {
        if (tag.tagName.text !== 'hideprops') continue;
        const text = typeof tag.comment === 'string' ? tag.comment : ts.getTextOfJSDocComment?.(tag.comment) ?? '';
        for (const n of text.split(/[\s,]+/)) if (n) names.add(n);
      }
      for (const m of node.members) {
        if (m.name && ts.getJSDocTags(m).some((t) => t.tagName.text === 'internal')) names.add(m.name.getText());
      }
      if (names.size) internal.set(node.name.getText(), names);
    },
    packageLinkPhase({ customElementsManifest }) {
      for (const mod of customElementsManifest.modules ?? []) {
        for (const decl of mod.declarations ?? []) {
          if (decl.attributes) decl.attributes = decl.attributes.filter((a) => !hidden(decl.name, a.fieldName ?? a.name));
          // A subclass that sets its own default (cm-account-menu: align = 'end') keeps the parent's attribute entry,
          // default and text included: take them from the subclass's field (review P34).
          for (const a of decl.attributes ?? []) {
            const m = a.fieldName && (decl.members ?? []).find((x) => x.kind === 'field' && x.name === a.fieldName);
            if (!m) continue;
            if (m.default !== undefined) a.default = m.default;
            if (m.description) a.description = m.description;
          }
          for (const m of decl.members ?? []) {
            if (!hidden(decl.name, m.name)) continue;
            m.privacy = 'private';
            delete m.attribute;
            delete m.reflects;
          }
        }
      }
    },
  };
}

export default {
  plugins: [hidePrivateApi()],
};
