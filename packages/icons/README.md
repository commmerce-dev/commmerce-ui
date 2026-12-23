# @commmerce/icons

Commmerce UI line icons: a 24px grid, 1.6px round stroke, coloured by `currentColor`.

Docs: https://commmerce.com/commmerceui/#icons

```js
import { icons, iconNames } from '@commmerce/icons'; // icons.cart === SVG path data
```

SVG files: `@commmerce/icons/svg/<name>.svg`. In apps, prefer the `<cm-icon name="cart">` element from
`@commmerce/ui`.

## One icon library for every Commmerce product

Every Commmerce product, platform and internal tool takes its icons from this package, so the same thing looks the
same everywhere.

- Use an icon from here. Do not paste an SVG, import another icon set or use an icon font in a product.
- If the icon you need is missing, add it here (`src/icons.json`: path data on a 24px grid for a 1.6px round stroke,
  no fill), run the package's tests, and upgrade the product. Check first that no icon already has that meaning.
- Free and open licences only. An icon is either drawn for Commmerce or adapted from a set whose licence allows
  commercial use and changes (MIT, ISC, Apache-2.0, CC0, or CC BY with its credit). Name the set and its licence
  in `THIRD_PARTY_NOTICES.txt` in the same change. Never add an icon from a paid or restricted set, a stock site
  or another product's interface.
- Logos are not icons and are not added here.

Today every icon in the package is an original Commmerce drawing.

The shared names of things (Home, Inbox, Reports, Settings...) and the icon each one uses are listed in the DESIGN.md that `npx @commmerce/cli init` writes, under "Shared names".

Support: support@commmerce.com
