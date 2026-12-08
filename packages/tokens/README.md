# @commmerce/tokens

Commmerce design tokens: colours, typography, spacing, radii and shadows. Every colour has a light and a dark value;
typography, spacing, radii and shadows have one value shared by both themes (a token given a dark value in the source
gets it in the dark theme).

Docs: https://commmerce.com/commmerceui/#foundations--tokens

```js
import '@commmerce/tokens/fonts.css';            // Poppins (and Dancing Script for typed signatures), self-hosted: dist/fonts/*.woff2 (SIL OFL 1.1)
import '@commmerce/tokens/tokens.css';           // CSS variables: --cm-bg-surface, --cm-text-default, …
import { tokens } from '@commmerce/tokens';       // tokens.bgSurface === 'var(--cm-bg-surface)'
import data from '@commmerce/tokens/tokens.json'; // every token with its value(s) and usage
```

Themes: set `data-cm-theme="light" | "dark" | "auto"` on any element. Every text and icon colour pair used by
Commmerce UI components meets WCAG AA contrast in both themes.

Support: support@commmerce.com
