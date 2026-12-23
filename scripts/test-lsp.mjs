import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const version = readFileSync('src/lib.rs', 'utf8').match(/const VERSION: &str = "([^"]+)"/)[1];
const jar = process.argv[2] || process.env.JUMPER_SERVER_JAR || (process.env.LOCALAPPDATA &&
  join(process.env.LOCALAPPDATA, 'Zed/extensions/work/jumper', 'jmp-' + version + '.jar'));
assert(jar && existsSync(jar), 'Pass the path to jmp.jar as the first argument');
const server = spawn('java', ['-cp', resolve(jar), 'me.padej.jumper.Main', '--lsp'],
  { windowsHide: true, stdio: ['pipe', 'pipe', 'inherit'] });
const pending = new Map();
server.on('exit', code => {
  for (const reply of pending.values()) reply({ error: 'Server exited with code ' + code });
});
let buffer = Buffer.alloc(0), id = 0;
server.stdout.on('data', chunk => {
  buffer = Buffer.concat([buffer, chunk]);
  for (;;) {
    const end = buffer.indexOf('\r\n\r\n');
    if (end < 0) return;
    const size = Number(buffer.toString('ascii', 0, end).match(/Content-Length:\s*(\d+)/i)[1]);
    if (buffer.length < end + 4 + size) return;
    const msg = JSON.parse(buffer.toString('utf8', end + 4, end + 4 + size));
    buffer = buffer.subarray(end + 4 + size);
    const key = msg.id ?? (msg.method === 'textDocument/publishDiagnostics' && msg.params.uri);
    pending.get(key)?.(msg);
  }
});
function send(method, params, key = ++id) {
  const body = JSON.stringify({ jsonrpc: '2.0', method, params,
    id: typeof key === 'number' ? key : undefined });
  const result = key && new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(key);
      reject(Error('Timeout: ' + method));
    }, 20000);
    pending.set(key, msg => {
      clearTimeout(timer);
      pending.delete(key);
      if (msg.error) reject(Error(JSON.stringify(msg.error)));
      else resolve(msg.id ? msg.result : msg.params.diagnostics);
    });
  });
  server.stdin.write('Content-Length: ' + Buffer.byteLength(body) + '\r\n\r\n' + body);
  return result;
}
let uri, text, versionId = 0;
const position = (needle, delta = 0) => {
  const offset = text.indexOf(needle);
  assert(offset >= 0, needle);
  const lines = text.slice(0, offset + delta).split('\n');
  return { line: lines.length - 1, character: lines.at(-1).length };
};
function request(method, at, extra = {}) {
  return send('textDocument/' + method, { textDocument: { uri }, position: at, ...extra });
}
async function open(name) {
  uri = pathToFileURL(resolve('tests', name)).href;
  text = readFileSync(new URL(uri), 'utf8');
  const diagnostics = await send('textDocument/didOpen', {
    textDocument: { uri, languageId: 'jumper', text, version: ++versionId },
  }, uri);
  assert.deepEqual(diagnostics.filter(d => d.severity <= 2).map(d => d.message), [], name);
}
function change(next) {
  text = next;
  return send('textDocument/didChange', { textDocument: { uri, version: ++versionId },
    contentChanges: [{ text }] }, uri);
}
async function definition(needle, delta, file, symbol) {
  const loc = await request('definition', position(needle, delta));
  assert(loc, 'Missing definition: ' + needle);
  const target = fileURLToPath(loc.uri);
  const { start, end } = loc.range;
  const line = readFileSync(target, 'utf8').split(/\r?\n/)[start.line];
  console.log(needle, '->', basename(target) + ':' + (start.line + 1));
  assert.equal(basename(target), file);
  if (symbol) assert.equal(line.slice(start.character, end.character), symbol);
  else assert.deepEqual(start, { line: 0, character: 0 });
}
async function labels(needle, delta) {
  const items = await request('completion', position(needle, delta));
  return (items?.items ?? items ?? []).map(i => i.label);
}
async function hover(needle, delta = 1) {
  const info = await request('hover', position(needle, delta));
  return info?.contents?.value ?? info?.contents ?? '';
}

// Report incomplete server features without requiring them to stay broken.
const gaps = [];
function probe(name, supported) {
  if (!supported) gaps.push(name);
}
function issues(diagnostics) {
  return diagnostics.filter(d => d.severity <= 2).map(d => d.message).join('\n');
}
try {
  const { capabilities } = await send('initialize', { processId: process.pid,
    rootUri: pathToFileURL(process.cwd()).href, capabilities: {} });
  console.log('Testing', jar);
  assert.equal(capabilities.textDocumentSync.change, 1);
  send('initialized', {}, null);
  await open('sample.jmp');
  await definition('Example.test', 1, 'sample.jmp', 'Example');
  await definition('test(2)', 1, 'sample.jmp', 'test');
  probe('static method hover', await hover('test(2)'));
  probe('static method completion', (await labels('Example.test', 8)).includes('test'));

  await open('navigation.jmp');
  const pos = position('tickets, 7', 2);
  await definition('tickets, 7', 2, 'navigation.jmp', 'tickets');
  await definition('multiply(tickets', 1, 'navigation.jmp', 'multiply');
  await definition('value *', 2, 'navigation.jmp', 'value');
  assert.match(await hover('multiply(tickets'), /int multiply/);
  assert.match((await request('signatureHelp', pos)).signatures[0].label, /int multiply/);
  const refs = await request('references', pos, { context: { includeDeclaration: true } });
  assert.equal(refs.length, 3);
  assert.equal((await request('documentHighlight', pos)).length, 3);
  assert.equal((await request('prepareRename', pos)).placeholder, 'tickets');
  const edits = (await request('rename', pos, { newName: 'count' })).changes[uri];
  assert.deepEqual(edits.map(e => e.newText), ['count', 'count', 'count']);
  assert((await request('documentSymbol')).some(s => s.name === 'multiply'));
  assert((await request('foldingRange')).length);
  const tokens = (await request('semanticTokens/full')).data;
  assert(tokens.length && tokens.length % 5 === 0);
  const original = text;
  await change(text.replace('    return', 'return'));
  const formatted = await request('formatting', undefined, { options: { tabSize: 4, insertSpaces: true } });
  assert(formatted[0].newText.includes('    return'));
  assert(issues(await change('int broken = ;\n')));
  assert.equal(issues(await change(original)), '');

  await open('lib/geometry.jmp');
  await open('imports.jmp');
  await definition('lib/geometry', 5, 'geometry.jmp', null);
  await definition('new Point', 5, 'geometry.jmp', 'Point');
  await definition('area(', 1, 'geometry.jmp', 'area');
  await definition('corner.x', 7, 'geometry.jmp', 'x');
  await definition('sum()', 1, 'geometry.jmp', 'sum');
  probe('module hover', await hover('area('));
  const call = position('area(', 1);
  assert.match((await request('signatureHelp', position('area(', 5))).signatures[0].label, /int area/);
  const uses = await request('references', call, { context: { includeDeclaration: true } });
  probe('module references', uses?.some(r => r.uri.endsWith('geometry.jmp')));
  probe('module rename', await request('prepareRename', call));
  probe('module completion', (await labels('area(', 0)).includes('area'));
  const imports = text;
  await change(imports.replace('geometry.jmp', 'geometry'));
  await definition('area(', 1, 'geometry.jmp', 'area');
  const missing = await change(imports.replace('geometry.jmp', 'missing.jmp'));
  assert.match(issues(missing), /Module not found.*missing/);
  assert.equal(issues(await change(imports)), '');

  await open('java-api.jmp');
  assert((await labels('java.util.ArrayList', 13)).includes('ArrayList'));
  await definition('util.ArrayList', 6, 'ArrayList.java', 'ArrayList');
  await definition('new ArrayList', 5, 'ArrayList.java', 'ArrayList');
  await definition('add(', 1, 'ArrayList.java', 'add');
  await definition('put(', 1, 'HashMap.java', 'put');
  await definition('max(', 1, 'Math.java', 'max');
  assert.match(await hover('add('), /java.util.ArrayList/);
  assert((await labels('names.add', 6)).includes('add'));
  const hints = await request('inlayHint', undefined, { range: { start: position('import'), end: position('== 5') } });
  assert(hints.some(h => h.label.includes('ArrayList')));
  const errors = await change('dyn rng = new Random();\n');
  const diagnostics = errors.filter(d => d.message.includes('Random'));
  assert(diagnostics.length);
  const actions = await request('codeAction', undefined, { range: diagnostics[0].range, context: { diagnostics } });
  assert(actions.some(a => a.edit.changes[uri][0].newText.includes('import java.util.Random;')));

  await open('server.jmc');
  assert.match(await hover('motd'), /Listening on 8081/);
  await definition('+ port', 3, 'server.jmc', 'port');
  const config = await labels('dyn server', 0);
  assert(config.includes('port') && config.includes('if'));
  assert(!['while', 'class', 'import'].some(kw => config.includes(kw)));
  assert.match(issues(await change(text + '\nwhile (false) {}\n')), /loop/i);
  assert.match(issues(await change('import java.util.ArrayList;\n')), /import|java/i);

  await open('policy/access.jma');
  await definition('allowClass', 1, 'Policy.java', 'allowClass');
  await definition('util.ArrayList', 6, 'ArrayList.java', 'ArrayList');
  assert.match(await hover('allowClass'), /Policy/);
  assert((await labels('Policy.', 7)).includes('allowClass'));
  assert((await labels('java.util.ArrayList', 13)).includes('ArrayList'));
  assert((await labels('denyMethod', 0)).includes('denyMethod'));
  assert.match(issues(await change('Policy.unknownRule();\n')), /unknownRule/);
  await open('policy/allowed.jmp');
  const members = await labels('queue.add', 6);
  assert(members.includes('add') && !members.includes('clear'));
  const deniedCall = await change(text.replace('// queue.clear()', 'queue.clear()'));
  assert.equal(deniedCall.find(d => /Access denied.*clear/.test(d.message))?.severity, 1);
  const deniedImport = await change('import java.io.File;\n');
  assert.equal(deniedImport.find(d => /Access denied.*File/.test(d.message))?.severity, 1);
  console.log('Verified local navigation, editing, Java, diagnostics, config and policy.');
  console.log('Unresolved probes:', gaps);
  await send('shutdown', null);
  send('exit', undefined, null);
  if (process.env.JUMPER_LSP_STRICT) assert.deepEqual(gaps, []);
} finally {
  server.stdin.end();
  setTimeout(() => server.kill(), 1000).unref();
}
