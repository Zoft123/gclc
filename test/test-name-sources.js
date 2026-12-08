'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const P = require('../lib/project');
const T = require('../lib/gcltext');

const root = path.resolve(__dirname, '..');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'gcx-name-sources-'));
const dict = path.join(root, 'data', 'dictionary.txt');
const labels = path.join(root, 'data', 'commands.txt');
const staleDict = path.join(temp, 'dictionary.txt');
const staleLabels = path.join(temp, 'commands.txt');

try {
  fs.writeFileSync(staleDict, 'gecko_sight_range050_alp\nLegacyFixtureWord\n');
  fs.writeFileSync(staleLabels, '0x4342cb -> StaleMultiplier\n0x123456 -> LegacyFixtureCommand\n');
  const bundle = P.loadNames(dict, labels);
  const defaults = P.loadNamesSources([dict, staleDict], [labels, staleLabels]);
  assert.strictEqual(defaults.labels.get(0x4342cb), 'DP_SetMultiplier');
  assert.strictEqual(defaults.labels.get(0x123456), 'LegacyFixtureCommand');
  assert.strictEqual(defaults.by.get(T.strcode('LegacyFixtureWord')), 'LegacyFixtureWord');
  assert.strictEqual(defaults.by.get(0xa64a2e), bundle.by.get(0xa64a2e));

  const customLabels = path.join(temp, 'custom-commands.txt');
  fs.writeFileSync(customLabels, '0x4342cb -> PreferredFixtureMultiplier\n');
  const custom = P.loadNamesSources([staleDict, dict], [customLabels, labels]);
  assert.strictEqual(custom.labels.get(0x4342cb), 'PreferredFixtureMultiplier');
  assert.strictEqual(custom.labels.get(0x5d0cc1), 'WpMng_SetAmmoCount');
  assert.strictEqual(custom.by.get(0xa64a2e), 'gecko_sight_range050_alp');

  // Node SEA builds supply bundled files as in-memory sources rather than filenames.
  const embedded = P.loadNamesSources(
    [{ key: 'sea:dictionary', text: 'EmbeddedFixtureWord\n' }],
    [{ key: 'sea:commands', text: '0x123456 -> EmbeddedFixtureCommand\n' }]
  );
  assert.strictEqual(embedded.by.get(T.strcode('EmbeddedFixtureWord')), 'EmbeddedFixtureWord');
  assert.strictEqual(embedded.labels.get(0x123456), 'EmbeddedFixtureCommand');

  const source = path.join(temp, 'stage', 'n001a', 'scenerio.gcx');
  fs.mkdirSync(path.dirname(source), { recursive: true });
  const script = 'gcx timestamp=0x0 seed=0x0\nmain {\ncommand [4ef1f0]\ncommand [5d0cc1]\ncommand [afe7f0]\ncommand [4342cb]\nprint [a64a2e]\n}\n';
  fs.writeFileSync(source, T.compileText(script, '', bundle).build());
  fs.copyFileSync(staleDict, path.join(path.dirname(source), 'dictionary.txt'));
  fs.copyFileSync(staleLabels, path.join(path.dirname(source), 'commands.txt'));

  const run = args => {
    const result = spawnSync(process.execPath, [path.join(root, 'bin', 'gcx.js'), ...args], { cwd: temp, encoding: 'utf8' });
    assert.strictEqual(result.status, 0, result.stdout + result.stderr);
    return result;
  };

  const output = path.join(temp, 'decompiled');
  run(['decompile', source, output]);
  let text = fs.readFileSync(path.join(output, 'script.gcl'), 'utf8');
  const expected = [[0x4ef1f0, 'ComNetPlayerSetArgs'], [0x5d0cc1, 'WpMng_SetAmmoCount'], [0xafe7f0, 'DP_SetActionPoint'], [0x4342cb, 'DP_SetMultiplier']];
  for (const [hash, label] of expected) assert(text.includes('[' + hash.toString(16) + '/' + label + ']'), label);
  assert(text.includes(bundle.by.get(0xa64a2e)), 'Bundled dictionary word must be emitted');
  const built = P.compileFolder(output, defaults);
  assert(Buffer.from(built.gcx.build()).equals(Buffer.from(P.readGcx(source).data)), 'Project must compile to the original GCX bytes');

  const customOutput = path.join(temp, 'cli-custom');
  run(['decompile', source, customOutput, '--labels', customLabels]);
  text = fs.readFileSync(path.join(customOutput, 'script.gcl'), 'utf8');
  assert(text.includes('[4342cb/PreferredFixtureMultiplier]'));
  assert(text.includes('[5d0cc1/WpMng_SetAmmoCount]'));

  console.log('PASS: standalone name discovery, bundled priority, local fallbacks, explicit overrides and byte-exact recompilation.');
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
