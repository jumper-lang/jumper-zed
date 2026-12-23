import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const read = path => readFileSync(path, 'utf8');

// Zed checks out a Git revision even for a local grammar.
const repo = resolve('.local/tree-sitter-jumper');
mkdirSync(repo, { recursive: true });
cpSync('grammar/grammar.js', join(repo, 'grammar.js'));
function run(command, ...args) {
  return execFileSync(command, args, { cwd: repo, encoding: 'utf8', windowsHide: true }).trim();
}
run('tree-sitter', 'generate', '--abi', '14');
run('git', 'init', '-q');
run('git', '-c', 'core.autocrlf=false', 'add', '-f', 'grammar.js', 'src');
if (run('git', 'diff', '--cached', '--name-only')) {
  run('git', '-c', 'user.name=Jumper', '-c', 'user.email=local@jumper.invalid',
      '-c', 'commit.gpgsign=false', 'commit', '-qm', 'Generate local Jumper parser');
}
const manifest = read('extension.template.toml')
  .replace('@GRAMMAR_URL@', pathToFileURL(repo).href)
  .replace('@GRAMMAR_REV@', run('git', 'rev-parse', 'HEAD'));
writeFileSync('extension.toml', manifest);

const data = {
  win32: join(process.env.LOCALAPPDATA || join(homedir(), 'AppData/Local'), 'Zed'),
  darwin: join(homedir(), 'Library/Application Support/Zed'),
  linux: join(process.env.XDG_DATA_HOME || join(homedir(), '.local/share'), 'zed'),
};
const installed = process.env.ZED_EXTENSIONS_DIR || join(data[process.platform], 'extensions/installed');
const base = join(installed, 'jetbrains-icons');
const source = join(base, 'icon_themes/jetbrains-icons.json');
const jetbrains = !process.argv.includes('--vscode') && existsSync(source);
const themes = jetbrains ? JSON.parse(read(source)).themes : [
  { appearance: 'dark' }, { appearance: 'light' },
];
if (jetbrains) {
  cpSync(join(base, 'icons'), 'icons/jetbrains-base', { recursive: true });
}
for (const theme of themes) {
  const dark = theme.appearance === 'dark';
  theme.name = dark ? 'Jumper Dark' : 'Jumper Light';
  for (const group of [theme.directory_icons, theme.chevron_icons, ...Object.values(theme.file_icons || {})]) {
    if (!group) continue;
    for (const [key, path] of Object.entries(group)) {
      if (typeof path === 'string') group[key] = path.replace('./icons/', './icons/jetbrains-base/');
    }
  }
  theme.file_suffixes ??= {};
  theme.file_icons ??= {};
  // Some JetBrains Icons releases refer to assets missing from common/.
  for (const icon of Object.values(theme.file_icons)) {
    if (existsSync(icon.path)) continue;
    const variant = icon.path.replace('/common/', '/' + theme.appearance + '/');
    icon.path = existsSync(variant) ? variant : theme.file_icons.default.path;
  }
  for (const ext of ['jmp', 'jmc', 'jma']) {
    const id = 'jumper-' + ext;
    const icon = jetbrains ? 'intellij/' + ext + (dark ? '_dark' : '') : 'vscode/' + ext;
    theme.file_suffixes[ext] = id;
    theme.file_icons[id] = { path: './icons/' + icon + '.svg' };
  }
}
mkdirSync('icon_themes', { recursive: true });
writeFileSync('icon_themes/jumper.json', JSON.stringify({
  $schema: 'https://zed.dev/schema/icon_themes/v0.3.0.json',
  name: 'Jumper', author: 'Padej_', themes,
}, null, 2) + '\n');
console.log('Jumper Dark / Light:', jetbrains ? 'JetBrains Icons + IntelliJ' : 'VS Code');
