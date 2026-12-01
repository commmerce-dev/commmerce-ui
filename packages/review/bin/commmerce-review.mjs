#!/usr/bin/env node
// @commmerce/review is the earlier name of @commmerce/cli: the same commands, shown as `commmerce-review`.
import { main } from '@commmerce/cli/cli';

main(process.argv.slice(2), { prog: 'commmerce-review' }).then((code) => { process.exitCode = code; });
