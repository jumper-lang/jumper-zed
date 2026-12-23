import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const fixture = resolve('tests/sample.jmp');
function treeSitter(...args) {
  return execFileSync('tree-sitter', args, {
    cwd: '.local/tree-sitter-jumper', windowsHide: true, encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}
treeSitter('parse', '-q', fixture, ...process.argv.slice(2).map(p => resolve(p)));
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
const { themes } = JSON.parse(readFileSync('icon_themes/jumper.json', 'utf8'));
assert.equal(themes.length, 2);
for (const theme of themes) {
  for (const icon of Object.values(theme.file_icons)) assert(existsSync(icon.path), icon.path);
  for (const ext of ['jmp', 'jmc', 'jma']) {
    const path = theme.file_icons[theme.file_suffixes[ext]].path;
    const dark = theme.appearance === 'dark';
    const prefix = theme.directory_icons ? 'intellij/' : 'vscode/';
    const suffix = theme.directory_icons && dark ? '_dark' : '';
    assert.equal(path, './icons/' + prefix + ext + suffix + '.svg');
  }
}
console.log('Parser, highlights, queries and icon paths OK');
