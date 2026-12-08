'use strict';

// Build a self-contained Windows executable with Node's Single Executable Application support.
// The end user does not need Node.js; Node 22+ is only required on the build machine.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const esbuild = require('esbuild');
const { inject } = require('postject');
const pkg = require('../package.json');

const root = path.resolve(__dirname, '..');
const dist = path.join(root, 'dist');
const bundle = path.join(dist, 'gclc.cjs');
const blob = path.join(dist, 'gclc.blob');
const config = path.join(dist, 'sea-config.json');
const exe = path.join(dist, 'gclc.exe');
const sentinel = 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2';

function run(command, args) {
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} exited with status ${result.status}`);
}

async function build() {
  if (process.platform !== 'win32') throw new Error('build:exe currently targets Windows; run it on Windows.');
  if (Number(process.versions.node.split('.')[0]) < 22) throw new Error('Building gclc.exe requires Node.js 22 or later.');

  fs.rmSync(dist, { recursive: true, force: true });
  fs.mkdirSync(dist, { recursive: true });

  console.log('Bundling the compiler and CLI...');
  await esbuild.build({
    entryPoints: [path.join(root, 'bin', 'gcx.js')],
    outfile: bundle,
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node22',
    external: ['node:sea'],
    sourcemap: false,
    minify: false,
    logLevel: 'info'
  });

  const seaConfig = {
    main: path.relative(root, bundle).replace(/\\/g, '/'),
    output: path.relative(root, blob).replace(/\\/g, '/'),
    disableExperimentalSEAWarning: true,
    assets: {
      'data/dictionary.txt': 'data/dictionary.txt',
      'data/commands.txt': 'data/commands.txt'
    }
  };
  fs.writeFileSync(config, JSON.stringify(seaConfig, null, 2) + '\n');

  console.log('Generating the Node SEA blob...');
  run(process.execPath, ['--experimental-sea-config', config]);

  console.log('Copying the Node runtime...');
  fs.copyFileSync(process.execPath, exe);

  console.log('Injecting the application and embedded name data...');
  await inject(exe, 'NODE_SEA_BLOB', fs.readFileSync(blob), {
    sentinelFuse: sentinel,
    overwrite: true
  });

  const check = spawnSync(exe, ['--version'], { cwd: root, encoding: 'utf8' });
  if (check.error) throw check.error;
  if (check.status !== 0 || check.stdout.trim() !== pkg.version) {
    throw new Error(`Executable smoke test failed (status ${check.status}): ${check.stdout}${check.stderr}`);
  }

  console.log(`Built ${exe}`);
  console.log(`Version: ${check.stdout.trim()}`);
  console.log(`Size: ${(fs.statSync(exe).size / 1024 / 1024).toFixed(1)} MiB`);
}

build().catch(error => {
  console.error('error: ' + error.message);
  process.exitCode = 1;
});
