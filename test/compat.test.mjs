/**
 * Compatibility pin for the plugin manifest.
 *
 * DSH 0.4.0-rc.1: dsh-app-boot's unmetRequirements() decides on engines.dsh
 * alone (peerDependencies are ignored when present) and evaluates it with
 * semver.satisfies(runtimeVersion, range, { includePrerelease: true }).
 * `<0.4.0-0` excluded every 0.4.0-rc.N, silently dropping the plugin row.
 * These tests pin the range's behaviour on the prerelease boundaries that
 * actually bit us. Zero dependencies: a tiny prerelease-aware comparator.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

/** Parse `M.m.p(-pre)`: the numeric triple plus lowercase prerelease ids. */
function parse(version) {
  const m = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/.exec(version.trim());
  assert.ok(m, `not a semantic version: ${version}`);
  return { maj: Number(m[1]), min: Number(m[2]), pat: Number(m[3]), pre: m[4] ? m[4].split('.') : [] };
}

/** semver precedence with prerelease identifiers (numeric < alphanumeric; numeric compared numerically). */
function compare(a, b) {
  for (const key of ['maj', 'min', 'pat']) {
    if (a[key] !== b[key]) return a[key] < b[key] ? -1 : 1;
  }
  if (a.pre.length === 0 && b.pre.length === 0) return 0;
  if (a.pre.length === 0) return 1;   // release > any prerelease
  if (b.pre.length === 0) return -1;
  for (let i = 0; i < Math.max(a.pre.length, b.pre.length); i += 1) {
    const x = a.pre[i];
    const y = b.pre[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    if (x === y) continue;
    const xn = /^\d+$/.test(x);
    const yn = /^\d+$/.test(y);
    if (xn && yn) return Number(x) < Number(y) ? -1 : 1;
    if (xn) return -1;                // numeric identifiers have lower precedence
    if (yn) return 1;
    return x < y ? -1 : 1;
  }
  return 0;
}

/** Only the two operators our engines range uses; includePrerelease is assumed (comparators are explicit). */
function satisfies(version, range) {
  const v = parse(version);
  for (const term of range.trim().split(/\s+/)) {
    const m = /^(>=|<=|>|<|=)(.+)$/.exec(term);
    assert.ok(m, `unsupported comparator: ${term}`);
    const c = compare(v, parse(m[2]));
    if (m[1] === '>=' && c < 0) return false;
    if (m[1] === '>' && c <= 0) return false;
    if (m[1] === '<=' && c > 0) return false;
    if (m[1] === '<' && c >= 0) return false;
    if (m[1] === '=' && c !== 0) return false;
  }
  return true;
}

test('compat: engines.dsh admits the DSH 0.4.0-rc.1 runtime', () => {
  assert.equal(satisfies('0.4.0-rc.1', pkg.engines.dsh), true);
  assert.equal(satisfies('0.4.0-0', pkg.engines.dsh), true);
  assert.equal(satisfies('0.4.0', pkg.engines.dsh), true);
});

test('compat: engines.dsh still admits every older host the code supports', () => {
  for (const v of ['0.2.1', '0.2.2-rc.3', '0.2.2-rc.5', '0.3.0-rc.2', '0.3.0-rc.5', '0.3.9']) {
    assert.equal(satisfies(v, pkg.engines.dsh), true, `${v} must be admitted`);
  }
});

test('compat: engines.dsh stops at the next minor so an untested 0.5 runtime is not silently claimed', () => {
  for (const v of ['0.5.0-0', '0.5.0-rc.1', '0.5.0', '0.6.0']) {
    assert.equal(satisfies(v, pkg.engines.dsh), false, `${v} is outside the tested matrix`);
  }
  assert.match(pkg.engines.dsh, /<\d+\.\d+\.0-0$/, 'the upper bound must be a next-minor prerelease bound');
});
