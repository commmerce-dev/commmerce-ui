# @commmerce/review

**This is the earlier name of [`@commmerce/cli`](https://www.npmjs.com/package/@commmerce/cli).** It runs the same
commands, as `commmerce-review`, so existing MCP setups, CI steps and scripts keep working. It stays published for
every 1.x release. New projects: use `@commmerce/cli` (command `commmerce`).

```sh
npx @commmerce/review check http://localhost:5173/orders   # same as: npx @commmerce/cli check ...
npx @commmerce/review mcp                                  # same as: npx @commmerce/cli mcp
```

Docs: https://commmerce.com/commmerceui/#apps--review
