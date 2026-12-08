'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const T = require('../lib/gcltext');
const pkg = require('../package.json');

const root = path.resolve(__dirname, '..');
const cli = path.join(root, 'bin', 'gcx.js');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'gcx-cli-'));
const names = new T.Names([], new Map());
const source = path.join(temp, 'source.gcx');
const script = `gcx timestamp=0x49d307e4 seed=0x00000000

proc 1 {
    command [123456] -W 4204
}

main {
    print $res:0
    @proc1
}
`;
const resources = '0 s "hello"\n1 v 1 "world"\n';
const original = Buffer.from(T.compileText(script, resources, names).build());
fs.writeFileSync(source, original);

function run(args, expected = 0) {
  const result = spawnSync(process.execPath, [cli, ...args], { cwd: temp, encoding: 'utf8' });
  assert.strictEqual(result.status, expected,
    `gcx ${args.join(' ')}\nstdout:\n${result.stdout}\nstderr:\n${result.stderr}`);
  return result;
}

try {
  let result = run(['--help']);
  assert.ok(result.stdout.includes('Gcx ' + pkg.version));
  assert.match(result.stdout, /decompile/);
  assert.match(result.stdout, /Original Gcx-compatible options/);

  result = run(['--version']);
  assert.strictEqual(result.stdout.trim(), pkg.version);

  result = run([], 2);
  assert.match(result.stderr, /no input file or command/);
  result = run(['--not-an-option'], 2);
  assert.match(result.stderr, /unknown option/);
  result = run(['--dict'], 2);
  assert.match(result.stderr, /missing value for --dict/);
  result = run(['missing.gcx'], 2);
  assert.match(result.stderr, /GCX input not found/);

  // A lone GCX path means decompile, just like the original Gcx executable.
  result = run(['source.gcx']);
  assert.match(result.stdout, /format mgs4/);
  assert.ok(fs.existsSync(path.join(temp, 'source', 'script.gcl')));
  assert.ok(fs.readFileSync(path.join(temp, 'source', 'resources.gcl'), 'utf8').endsWith(resources));

  // Original option spellings work; -res also writes numbered binary resources.
  result = run(['-decompile', '-mgs4', '-res', 'source.gcx', 'legacy']);
  assert.match(result.stdout, /binary resources/);
  assert.strictEqual(fs.readdirSync(path.join(temp, 'legacy_strres')).filter(f => f.endsWith('.bin')).length, 2);
  assert.ok(fs.existsSync(path.join(temp, 'legacy_strres', '0.bin')));
  assert.ok(fs.existsSync(path.join(temp, 'legacy_strres', '1.bin')));

  result = run(['verify', '--format', 'auto', 'source.gcx']);
  assert.match(result.stdout, /^OK\s+/m);

  result = run(['compile', 'source', path.join('nested', 'rebuilt.gcx')]);
  assert.match(result.stdout, /format mgs4/);
  assert.ok(fs.readFileSync(path.join(temp, 'nested', 'rebuilt.gcx')).equals(original), 'compiled bytes must match the source');

  // A project directory is inferred as compile input when no command is given.
  run(['source', 'inferred.gcx']);
  assert.ok(fs.readFileSync(path.join(temp, 'inferred.gcx')).equals(original));

  console.log('PASS: standalone CLI help, errors, decompile, legacy options, raw resources, compile and verify.');
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
