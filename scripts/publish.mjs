// Publishes @commmerce/tokens, icons, ui, ui-react, app-bridge, cli and review (the wrapper that depends on cli) to npm, in dependency order.
//   node scripts/publish.mjs        dry run: builds, tests, and shows exactly what would be published
//   node scripts/publish.mjs --yes  publishes (needs `npm login` as the npm user "commmerce", which owns the @commmerce scope)
// The release workflow splits this in two jobs (review R39), so install scripts never run where the npm id-token is:
//   node scripts/publish.mjs --pack <dir>         builds, tests and writes one tarball per package into <dir>
//   node scripts/publish.mjs --yes --from <dir>   publishes those tarballs as they are: no install, build or scripts
//   node scripts/publish.mjs --check --from <dir> only checks the tarballs (name, version, nothing else in <dir>)
import { execSync, execFileSync } from 'node:child_process';
import { readFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
const yes = process.argv.includes('--yes');
const argOf = (flag) => { const i = process.argv.indexOf(flag); return i >= 0 ? process.argv[i + 1] : undefined; };
const packDir = argOf('--pack');
const fromDir = argOf('--from');
if (packDir && fromDir) throw new Error('--pack and --from are separate steps');
if ((process.argv.includes('--pack') && !packDir) || (process.argv.includes('--from') && !fromDir)) throw new Error('--pack and --from need a folder');
const run = (cmd) => { console.log(`$ ${cmd}`); execSync(cmd, { stdio: 'inherit' }); };
const names = ['tokens', 'icons', 'ui', 'ui-react', 'app-bridge', 'cli', 'review'];
const versions = names.map((n) => JSON.parse(readFileSync(`packages/${n}/package.json`, 'utf8')).version);
if (new Set(versions).size !== 1) throw new Error(`versions differ: ${versions.join(', ')}`);
const version = versions[0];
console.log(`Commmerce UI ${version}${yes ? '' : ' (dry run)'}`);
// In GitHub Actions with an id-token, npm authenticates each publish through trusted publishing (OIDC). There is no
// login session, so `npm whoami` would fail; only check the login when publishing from a machine.
const oidc = !!process.env.ACTIONS_ID_TOKEN_REQUEST_URL;
if (yes && !oidc) {
  try { console.log(`npm user: ${execSync('npm whoami').toString().trim()}`); }
  catch { throw new Error('Not logged in to npm. Run `npm login` first.'); }
}
if (yes && oidc) console.log('npm: trusted publishing (OIDC) from GitHub Actions');
// npm pack names a scoped package's tarball <scope>-<name>-<version>.tgz.
const tarball = (dir, n) => join(resolve(dir), `commmerce-${n}-${version}.tgz`);
if (!fromDir) {
  run('npm run build');
  run('npm test');
  run('node scripts/build-docs.mjs');          // fails if the release note for this version is missing
  run('node scripts/test-packages.mjs chromium');
}
if (packDir) {
  mkdirSync(packDir, { recursive: true });
  for (const n of names) run(`npm pack --workspace @commmerce/${n} --pack-destination ${JSON.stringify(resolve(packDir))}`);
  for (const n of names) if (!existsSync(tarball(packDir, n))) throw new Error(`missing ${tarball(packDir, n)}`);
  console.log(`Packed ${version} into ${packDir}. Publish with: node scripts/publish.mjs --yes --from ${packDir}`);
  process.exit(0);
}
if (fromDir) {
  // Review P30: publish only what this release should be. The folder holds exactly one tarball per package, and each
  // one's own package.json has the right name and this version (and the tag's, in the release workflow).
  for (const n of names) if (!existsSync(tarball(fromDir, n))) throw new Error(`missing ${tarball(fromDir, n)}`);
  const expected = new Set(names.map((n) => `commmerce-${n}-${version}.tgz`));
  const extra = readdirSync(fromDir).filter((f) => !expected.has(f));
  if (extra.length) throw new Error(`unexpected files in ${fromDir}: ${extra.join(', ')}`);
  const tagVersion = process.env.GITHUB_REF_TYPE === 'tag' ? process.env.GITHUB_REF_NAME?.replace(/^v/, '') : undefined;
  if (tagVersion !== undefined && tagVersion !== version) throw new Error(`tag v${tagVersion} does not match the packages' ${version}`);
  for (const n of names) {
    let pkg;
    try { pkg = JSON.parse(execFileSync('tar', ['-xzOf', tarball(fromDir, n), 'package/package.json'], { encoding: 'utf8' })); }
    catch { throw new Error(`${tarball(fromDir, n)}: no readable package/package.json`); }
    if (pkg.name !== `@commmerce/${n}`) throw new Error(`${tarball(fromDir, n)} holds ${pkg.name}, not @commmerce/${n}`);
    if (pkg.version !== version) throw new Error(`${tarball(fromDir, n)} holds version ${pkg.version}, not ${version}`);
  }
  console.log(`Checked ${names.length} tarballs: names and version ${version} match.`);
  if (process.argv.includes('--check')) process.exit(0);
}
// Release candidates (1.0.0-rc.1) go to the `next` dist-tag, so `npm install @commmerce/ui` keeps the last final release.
const tag = version.includes('-') ? ' --tag next' : '';
for (const n of names) {
  // Trusted publishing (OIDC) can't create a package: a new one must be published once by hand (npm login as "commmerce")
  // and given its trusted publisher first. Until then the release skips it instead of failing after the others are out.
  if (yes && oidc) {
    try { execSync(`npm view @commmerce/${n} name`, { stdio: 'ignore' }); }
    catch { console.warn(`::warning::@commmerce/${n} is not on npm yet: publish it once by hand and add its trusted publisher. Skipped.`); continue; }
  }
  // Already on npm at this version (e.g. a new package's first publish was done by hand): skip instead of failing.
  let published = '';
  try { published = execSync(`npm view @commmerce/${n}@${version} version`, { stdio: 'pipe' }).toString().trim(); } catch {}
  if (published === version) { console.log(`@commmerce/${n}@${version} is already on npm. Skipped.`); continue; }
  if (fromDir) {
    const args = ['publish', tarball(fromDir, n), '--access', 'public', '--ignore-scripts', ...(tag ? ['--tag', 'next'] : []), ...(yes ? [] : ['--dry-run'])];
    console.log(`$ npm ${args.join(' ')}`);
    execFileSync('npm', args, { stdio: 'inherit' });
  } else {
    run(`npm publish --workspace @commmerce/${n} --access public${tag}${yes ? '' : ' --dry-run'}`);
  }
}
console.log(yes ? `Published ${version}. Tag it: git tag v${version} && git push --tags` : 'Dry run complete. Re-run with --yes to publish.');
