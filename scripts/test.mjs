import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const fixture = resolve('tests/sample.jmp');
const manifest = readFileSync('extension.toml', 'utf8');
const [, url, rev] = manifest.match(/\[grammars\.jumper\]\s+repository = "([^"]+)"\s+rev = "([a-f0-9]{40})"/);
const grammar = resolve('grammars/jumper');
function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8', windowsHide: true }).trim();
}
if (!existsSync(grammar)) {
  git('clone', '--quiet', '--no-checkout', url, grammar);
  git('-C', grammar, 'checkout', '--quiet', '--detach', rev);
}
assert.equal(git('-C', grammar, 'rev-parse', 'HEAD'), rev, 'Rebuild the dev extension to update its grammar');

function treeSitter(...args) {
  return execFileSync('tree-sitter', args, {
    cwd: grammar, windowsHide: true, encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}
const examples = readdirSync('tests', { recursive: true })
  .filter(name => /\.jm[apc]$/.test(name))
  .map(name => resolve('tests', name));
treeSitter('parse', '-q', ...examples, ...process.argv.slice(2).map(p => resolve(p)));
for (const name of ['brackets', 'indents', 'overrides', 'highlights']) {
  const result = treeSitter('query', resolve('languages/jumper/' + name + '.scm'), fixture);
  if (name !== 'highlights') continue;
  for (const [capture, text] of [
    ['variable', 'size'], ['property', 'key'], ['function.method', 'test'],
    ['number', '0xFF_FFL'], ['number', '1_000'], ['number', '1.2e-3D'],
    ['string.escape', '\\n'], ['comment', '/* table */'],
  ]) {
    assert(result.split('\n').some(line => line.includes(' - ' + capture + ',') &&
      line.includes('text: `' + text + '`')), capture + ': ' + text);
  }
}
console.log('Parser, highlights and queries OK');
