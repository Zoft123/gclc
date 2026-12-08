#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const P = require('../lib/project');
const pkg = require('../package.json');

const HELP = `Gcx ${pkg.version} - Metal Gear GCX script compiler and decompiler

Usage:
  gcx [options] <file.gcx> [outdir]
  gcx decompile [options] <file.gcx> [outdir]
  gcx compile [options] <project-dir> [out.gcx]
  gcx verify [options] <file.gcx> [more.gcx ...]

Commands:
  decompile  Write script.gcl, resources.gcl and, when present, font.bin.
             The default output is a folder beside the input, without .gcx.
  compile    Compile a decompiled project. The default output is <project-dir>.gcx.
             MGO2 projects are re-encrypted automatically when required.
  verify     Decompile and compile in memory, then compare every byte.

Options:
  --dict FILE          Preferred dictionary.txt; bundled names remain as fallback.
  --labels FILE        Preferred commands.txt; bundled labels remain as fallback.
  --key stage/NAME     MGO2 encryption key when it cannot be inferred from the path.
  --no-encrypt         Write plain GCX when compiling an encrypted MGO2 project.
  --format FORMAT      Force mgs3, mgs4 or pw when reading; default: auto-detect.
  --raw-resources      Also export numbered binary resources to <outdir>_strres/.
  -h, --help           Show this help.
  -v, --version        Show the version.

Original Gcx-compatible options:
  -d, -decompile       Decompile (the default for a .gcx input).
  -c, -compile         Compile a project (supported by this implementation).
  -3, -mgs3            Force the MGS3 dialect.
  -4, -mgs4            Force the MGS4 dialect.
  -res                  Same as --raw-resources.
  -nores                Do not export raw binary resources (the default).

Examples:
  gcx scenerio.gcx
  gcx decompile scenerio.gcx scenerio-project
  gcx compile scenerio-project scenerio.gcx
  gcx verify scenerio.gcx
  gcx -decompile -mgs3 -res 180720.gcx output

Exit codes: 0 success, 1 processing or verification failure, 2 invalid usage.`;

class UsageError extends Error {}

// Bundled name files take priority over auto-discovered local copies; explicit flags override the bundle.
function nameSources(name, start, explicit) {
  const files = [explicit, path.join(__dirname, '..', 'data', name)];
  let dir = start ? path.resolve(start) : null;
  if (dir && fs.existsSync(dir) && !fs.statSync(dir).isDirectory()) dir = path.dirname(dir);
  for (let i = 0; dir && i <= 4; i++) {
    const p = path.join(dir, name);
    if (fs.existsSync(p)) files.push(p);
    const up = path.dirname(dir);
    if (up === dir) break;
    dir = up;
  }
  for (const d of [process.cwd(), path.join(__dirname, '..', 'data')]) {
    const p = path.join(d, name);
    if (fs.existsSync(p)) files.push(p);
  }
  return [...new Set(files.filter(p => p && fs.existsSync(p)))];
}

// In a Node single-executable application the bundled name files are SEA assets,
// not external files. Keep them at the same priority as data/ in the source build.
function commandNameSources(name, start, explicit) {
  const sources = nameSources(name, start, explicit);
  let sea;
  try { sea = require('node:sea'); } catch (e) { return sources; }
  if (!sea.isSea()) return sources;
  const bundled = path.join(__dirname, '..', 'data', name);
  const withoutBundle = sources.filter(source => source !== bundled);
  const asset = {
    key: 'sea:data/' + name,
    text: Buffer.from(sea.getAsset('data/' + name)).toString('latin1')
  };
  withoutBundle.splice(explicit ? 1 : 0, 0, asset);
  return withoutBundle;
}

function parseArguments(argv) {
  const opts = { dict: null, labels: null, key: null, noEncrypt: false, format: null, rawResources: false };
  const args = [];
  let mode = null;
  let help = false;
  let version = false;
  let endOptions = false;

  const setMode = value => {
    if (mode && mode !== value) throw new UsageError(`conflicting commands: ${mode} and ${value}`);
    mode = value;
  };
  const takeValue = (flag, i) => {
    if (i + 1 >= argv.length) throw new UsageError(`missing value for ${flag}`);
    return argv[i + 1];
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const flag = arg.toLowerCase();
    if (endOptions) { args.push(arg); continue; }
    if (arg === '--') { endOptions = true; continue; }
    if (flag === '-h' || flag === '--help') { help = true; continue; }
    if (flag === '-v' || flag === '--version') { version = true; continue; }
    if (flag === '--dict' || flag === '--labels' || flag === '--key' || flag === '--format') {
      const value = takeValue(arg, i);
      i++;
      if (flag === '--dict') opts.dict = value;
      else if (flag === '--labels') opts.labels = value;
      else if (flag === '--key') opts.key = value;
      else {
        const format = value.toLowerCase();
        if (!['auto', 'mgs3', 'mgs4', 'pw'].includes(format)) {
          throw new UsageError(`unknown format "${value}" (expected auto, mgs3, mgs4 or pw)`);
        }
        opts.format = format === 'auto' ? null : format;
      }
      continue;
    }
    if (flag === '-d' || flag === '-decompile') { setMode('decompile'); continue; }
    if (flag === '-c' || flag === '-compile') { setMode('compile'); continue; }
    if (flag === '-3' || flag === '-mgs3') { opts.format = 'mgs3'; continue; }
    if (flag === '-4' || flag === '-mgs4') { opts.format = 'mgs4'; continue; }
    if (flag === '-res' || flag === '--res' || flag === '--raw-resources') { opts.rawResources = true; continue; }
    if (flag === '-nores' || flag === '--no-raw-resources') { opts.rawResources = false; continue; }
    if (flag === '--no-encrypt') { opts.noEncrypt = true; continue; }
    if (arg.startsWith('-')) throw new UsageError(`unknown option "${arg}"`);
    args.push(arg);
  }

  if (args.length) {
    const command = args[0].toLowerCase();
    const aliases = { decompile: 'decompile', d: 'decompile', compile: 'compile', c: 'compile', verify: 'verify', v: 'verify' };
    if (aliases[command]) {
      if (mode && mode !== aliases[command]) throw new UsageError(`conflicting commands: ${mode} and ${aliases[command]}`);
      mode = aliases[command];
      args.shift();
    }
  }

  if (!mode && args.length) {
    mode = fs.existsSync(args[0]) && fs.statSync(args[0]).isDirectory() && fs.existsSync(path.join(args[0], 'script.gcl'))
      ? 'compile'
      : 'decompile';
  }
  return { mode, args, opts, help, version };
}

function requireFile(file, description) {
  if (!file || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    throw new UsageError(`${description} not found: ${file || '(missing path)'}`);
  }
}

function validate(command) {
  const { mode, args, opts } = command;
  if (!mode) throw new UsageError('no input file or command was provided');
  const max = mode === 'verify' ? Infinity : 2;
  const min = 1;
  if (args.length < min) throw new UsageError(`${mode} requires ${mode === 'compile' ? 'a project directory' : 'a GCX file'}`);
  if (args.length > max) throw new UsageError(`too many arguments for ${mode}`);
  if (mode === 'compile') {
    if (!fs.existsSync(args[0]) || !fs.statSync(args[0]).isDirectory()) throw new UsageError(`project directory not found: ${args[0]}`);
    requireFile(path.join(args[0], 'script.gcl'), 'project script');
  } else {
    for (const file of args.slice(0, mode === 'decompile' ? 1 : undefined)) requireFile(file, 'GCX input');
  }
  if (opts.dict) requireFile(opts.dict, 'dictionary');
  if (opts.labels) requireFile(opts.labels, 'command label file');
}

function main(argv, io = console) {
  let command;
  try {
    command = parseArguments(argv);
    if (command.help) { io.log(HELP); return 0; }
    if (command.version) { io.log(pkg.version); return 0; }
    validate(command);
  } catch (e) {
    if (!(e instanceof UsageError)) throw e;
    io.error('error: ' + e.message);
    io.error('Run "gcx --help" for usage.');
    return 2;
  }

  const { mode, args, opts } = command;
  const names = P.loadNamesSources(
    commandNameSources('dictionary.txt', args[0], opts.dict),
    commandNameSources('commands.txt', args[0], opts.labels)
  );

  if (mode === 'decompile') {
    const [src, out] = args;
    const dir = out || path.join(path.dirname(src), path.basename(src, path.extname(src)));
    const r = P.decompileToFolder(src, dir, names, opts.key, opts);
    io.log(`wrote ${dir} (${r.gcx.table.length} procs, ${r.gcx.resources.length} resources${r.key ? `, decrypted with ${r.key}` : ''}, format ${r.gcx.format})`);
    if (r.rawDir) io.log(`wrote ${r.rawDir} (${r.gcx.resources.length} binary resources)`);
    return 0;
  }

  if (mode === 'compile') {
    const [dir, out] = args;
    const dest = out || path.join(path.dirname(path.resolve(dir)), path.basename(path.resolve(dir)) + '.gcx');
    const r = P.compileFolder(dir, names, Object.assign({}, opts, { dest }));
    fs.mkdirSync(path.dirname(path.resolve(dest)), { recursive: true });
    fs.writeFileSync(dest, r.bytes);
    io.log(`wrote ${dest} (${r.bytes.length} bytes${r.key ? `, encrypted with ${r.key}` : ''}, format ${r.gcx.format})`);
    return 0;
  }

  let bad = 0;
  for (const file of args) {
    try {
      const r = P.verify(file, names, opts.key, opts.format);
      io.log(`${r.ok ? 'OK  ' : 'FAIL'}  text round trip ${r.textOk}, binary ${r.binaryOk}  ${file}`);
      if (!r.ok) bad++;
    } catch (e) {
      io.error(`ERR   ${e.message}  ${file}`);
      bad++;
    }
  }
  return bad ? 1 : 0;
}

if (require.main === module) {
  try { process.exitCode = main(process.argv.slice(2)); }
  catch (e) {
    console.error('error: ' + e.message);
    process.exitCode = 1;
  }
}

module.exports = { HELP, UsageError, nameSources, parseArguments, main };
