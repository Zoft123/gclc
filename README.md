# GCLC — Metal Gear script decompiler and compiler

An unofficial, standalone command-line decompiler, compiler and byte-exact round-trip verifier for the GCLC/GCL
scripting system and GCX bytecode created at Konami/Kojima Productions for the Metal Gear series.
It supports Metal Gear Solid 4, Metal Gear Online 2, Metal Gear Arcade, Metal Gear Solid 3 / Metal Gear Online
(PS2 and PS3 HD), Portable Ops (PSP) and Peace Walker (PS3 HD). No editor or IDE is required.

GCX files are the compiled form of GCL (Game Command Language), the TCL-like scripting language used by the MGS3
and MGS4 engines. Decompiling creates an editable project containing `script.gcl` and `resources.gcl`. An unedited
project compiles back to the original file **byte for byte**; edited projects get every size, offset and table rebuilt.

The command-line style is compatible with the original Gcx decompiler, while this implementation also supports
compilation, verification, automatic dialect detection and MGO2 decryption/re-encryption.

## Windows executable — no installation required

Download `gclc.exe` from the [latest release](https://github.com/Zoft123/gclc/releases/latest) and run it from
`cmd.exe` or PowerShell:

```bat
gclc.exe --help
gclc.exe scenerio.gcx
gclc.exe compile scenerio scenerio-modified.gcx
gclc.exe verify scenerio.gcx
```

The approximately 82 MiB executable embeds the Node.js runtime, the complete compiler/decompiler and both name
databases. It does **not** require Node.js, Visual Studio Code, npm, a `data/` folder or any other accompanying file.
You can move `gclc.exe` anywhere or add its folder to `PATH`. It is currently provided for 64-bit Windows and is not
code-signed, so Windows SmartScreen may ask for confirmation.

The examples below use `gcx` as the command name; Windows executable users can substitute `gclc.exe`.

## Running from source

Source users need Node.js 18 or later: <https://nodejs.org/>. No third-party runtime packages or build step is needed.
From this folder on Windows:

```bat
gcx.cmd --help
gcx.cmd scenerio.gcx
```

On Linux or macOS:

```sh
./gcx --help
./gcx scenerio.gcx
```

You can also invoke the CLI directly on any platform:

```sh
node bin/gcx.js scenerio.gcx
```

To make `gcx` available everywhere, either add this folder to your `PATH` on Windows or run:

```sh
npm install -g .
```

That global install only creates the command launcher; it does not download runtime dependencies.

## Quick start

Decompile `scenerio.gcx` into a `scenerio/` project beside it:

```sh
gcx scenerio.gcx
# equivalent to:
gcx decompile scenerio.gcx scenerio
```

Edit `scenerio/script.gcl` and `scenerio/resources.gcl`, then compile:

```sh
gcx compile scenerio scenerio-modified.gcx
```

If the output argument is omitted, Compile writes `<project-folder>.gcx` next to the project folder.

Check that an original GCX survives decompilation and compilation without a single changed byte:

```sh
gcx verify scenerio.gcx
gcx verify first.gcx second.gcx third.gcx
```

`verify` returns exit code 0 only when every file passes.

## Original Gcx-style commands

The original option spellings are accepted:

```sh
gcx "path\to\scenerio.gcx"
gcx -res "path\to\scenerio.gcx"
gcx -mgs3 -res "path\to\180720.gcx"
gcx -decompile -mgs4 "path\to\scenerio.gcx"
```

- Decompile and MGS4 were the original defaults. Here the dialect is automatically detected unless `-mgs3`,
  `-mgs4` or `--format` forces it.
- `-res` / `--raw-resources` exports numbered `.bin` resources to `<outdir>_strres/`, in addition to the editable
  `resources.gcl` that is always produced.
- `-nores` disables raw resource export, which is already off by default.
- `-c` / `-compile` performs a real compilation in this implementation.

Use `--` before a path that begins with `-`.

## Commands and options

```text
gcx [options] <file.gcx> [outdir]
gcx decompile [options] <file.gcx> [outdir]
gcx compile [options] <project-dir> [out.gcx]
gcx verify [options] <file.gcx> [more.gcx ...]
```

| Option | Meaning |
|---|---|
| `--dict FILE` | Preferred `dictionary.txt`; bundled names remain available as fallback |
| `--labels FILE` | Preferred `commands.txt`; bundled command labels remain available as fallback |
| `--key stage/NAME` | MGO2 key when it cannot be inferred from the input/output path |
| `--no-encrypt` | Compile plain GCX even when the project contains an MGO2 key |
| `--format auto\|mgs3\|mgs4\|pw` | Select the dialect used when reading GCX; default is automatic |
| `--raw-resources`, `-res` | Also export numbered binary resources |
| `-h`, `--help` | Full command help |
| `-v`, `--version` | Print the tool version |

Exit codes are **0** for success, **1** for processing or verification failure and **2** for invalid command-line usage.

## Encryption

Encrypted MGO2 files are decrypted automatically during decompilation and re-encrypted during compilation. The key
is normally the `stage/<name>` folder in the file path. Use `--key stage/NAME` when that folder is not present.
The key is also recorded in the decompiled script header.

When the path contains a disc or PSN title ID, that location determines encryption:

| Title IDs | `USRDIR/mgs` (MGS4) | `USRDIR/o` (MGO2) |
|---|---|---|
| BLUS30109, BLES00246, BLJM67001, BLJM67002, BLJM67003, BLJM57001, BLUS30148, BLAS55004, BLAS55005, BLKS25002 | plain | encrypted |
| NPUB31633, NPEB02182, NPJB00698 (PSN releases) | encrypted | encrypted |
| BLJM60082 (standalone MGO disc) | — | encrypted |

The compile destination follows the same rules. Keep a backup before replacing a game file.

## Supported dialects

The reader detects the dialect from the binary instead of relying only on the command line. If the timestamp-based
guess does not parse, the other principal dialect is tried automatically.

| | MGS4 / MGO2 / MGA | MGS3 / MGO1 (PS2) | MGS3 HD (PS3) | Portable Ops (PSP) |
|---|---|---|---|---|
| Options | letter + 3-byte name hash (`-wp_id 7`) | letter only (`-W 4204`) | letter only | letter only |
| File start | header timestamp (2008+) | timestamp `0x4371BEDB` (Nov 2005) | magic `LCGB`, then a 2006 timestamp | timestamp `0x4531E19C` (Oct 2006) |
| Decompiled header | `gcx timestamp=…` | `gcx format=mgs3 timestamp=…` | `gcx format=mgs3 magic=LCGB timestamp=…` | `gcx format=mgs3 timestamp=…` |

Peace Walker uses the MGS4 dialect with named procs. Its proc table is followed by sorted 24-bit name hashes, and
calls hold name hashes instead of proc numbers. The decompiled header is `gcx format=pw …`:

```gcl
proc 12:1=[0bf5e8] {
    @proc40 1
}
```

When compiling, `@procN` and `p:procN` become proc N's name hash. `@proc[0bf5e8]` and `p:proc[0bf5e8]` specify a
hash directly.

## Project files

A decompiled project contains:

| File | Purpose |
|---|---|
| `script.gcl` | Procs, main script, commands, expressions and GCX header information |
| `resources.gcl` | Editable strings and value lists, one resource per line |
| `font.bin` | Original font data, only when the GCX contains it |
| `<project>_strres/N.bin` | Optional raw resources produced by `-res`; outside the project folder |

The text format preserves unusual compiler encodings with annotations so an unedited decompilation remains
byte-exact. Names from dictionaries affect only readability, never the compiled hashes.

## The GCL text format

```gcl
gcx timestamp=0x49d307e4 seed=0x00000000

proc 22 {
    command [5d0cc1] \
        -wp_id 7 \
        -num 80
}

proc 125 {
    if (4 == {
        command [f576c7/COM_svGetRule]
    }) {
        @proc121
        @proc22
    } else {
        @proc34
    }
}

main {
    ...
}
```

| Syntax | Meaning |
|---|---|
| `proc 3 7:1 { … }` | Proc declarations; ids are 1-based and run 1..N without gaps; `7:1` means id 7, flags 1 |
| `name args… -option values… \` | A command; a trailing backslash continues it on the next line |
| `if (…) { } else if (…) { } else { }` | Control flow |
| `switch (…) { case X { } default { } }` | Switch control flow |
| `@proc12 1 2` | Call proc 12 with arguments |
| `proc 12=[0bf5e8] { … }` | Peace Walker proc 12 with the specified name hash |
| `@proc20:select` | MGS3/MGO1 select call; the game selects a proc variant using its flags |
| `p:proc12` | Pass proc 12 by reference |
| `word`, `[c2c7a0]`, `[ce2d24/NewSky]` | A 24-bit hash, with an optional display label |
| `80`, `300:s32`, `5:u16` | Numbers; a type suffix preserves an explicit encoding |
| `"text"`, `e"テキスト"`, `b"\x00\x01"` | UTF-8 string, EUC-JP string or exact bytes |
| `$res:12` | Resource 12 from `resources.gcl` |
| `$status`, `$arg1`, `$local0` | Last result, proc argument or proc-local variable |
| `$s32@link:a9c`, `$bit@var:20.b3` | Game variable: type, region, offset and optional bit |
| `(($arg1 + 2) * 70000)` | Fully parenthesised expression |
| `%(short=1)`, `%(w=1)`, `%(noend)` | Original-compiler quirks retained for byte-exact rebuilding |

`resources.gcl` uses `index kind content`, where kind is `s` for a string or `v` for a value list. Add resources at
the end with the next sequential index and refer to them as `$res:N`.

## Translating texts

Stage scripts often contain item names, descriptions, menu entries, prompts and messages. After decompilation these
are ordinary strings in `resources.gcl`, and occasionally in `script.gcl`:

```gcl
1 v 1 "KNIFE" "SURVIVAL KNIFE"
77 s "End Online Mode"
```

- Change only the text between quotes; retain the resource index, kind and numbers.
- Keep the original string kind: `"…"` is UTF-8/ASCII and `e"…"` is EUC-JP.
- Strings in value lists or directly in `script.gcl` hold at most 254 bytes. Standalone `s` resources have no such
  limit. The compiler reports strings that exceed the limit.
- Sizes and offsets are rebuilt automatically, but the game's fonts and on-screen space still impose their own limits.

Compile the project, back up the original GCX and test the modified file in the game.

## Dictionary and command names

Two bundled files make hashes readable:

- `data/dictionary.txt` — known strings for actor types, options and other 24-bit hashes.
- `data/commands.txt` — handler labels shown as `[f576c7/COM_svGetRule]`.

Bundled names take priority over automatically discovered local copies. A `dictionary.txt` or `commands.txt` beside
the input/project, up to four folders above it, or in the current directory supplements missing bundled names.
Explicit `--dict` and `--labels` files take priority while retaining bundled fallbacks.

## Development

```text
bin/gcx.js          Standalone command-line interface
lib/gcx.js          GCX container and bytecode parser/rebuilder
lib/gcltext.js      GCL text emitter, parser and compiler
lib/project.js      Projects, names and MGO2 file handling
lib/mgo2crypt.js    MGO2 encryption
data/               Bundled dictionary and command labels
scripts/build-exe.js Windows self-contained executable build
test/               Standalone unit and CLI integration tests
gcx.cmd             Windows launcher
gcx                 Unix launcher
```

Run all tests without game files:

```sh
npm test
```

Or run the suites individually:

```sh
node test/test-mgs3.js
node test/test-cli.js
node test/test-name-sources.js
```

Test real files with `node bin/gcx.js verify path/to/file.gcx`; every file must report `OK`.

### Building the Windows executable

On 64-bit Windows with Node.js 22 or later:

```bat
npm install
npm run build:exe
```

This writes `dist/gclc.exe`, bundles the application with esbuild, creates a Node SEA blob containing the two name
files and injects it into a copy of the Node runtime with postject. The build performs a version smoke test. esbuild
and postject are build-only dependencies; they are not needed to run the source CLI or the finished executable.

## Credits

- Format knowledge from the games' GCL interpreter and the MGS2 `gclconv` sources.
- The dictionary and command lists started with Jayveer's [Gcx](https://github.com/Jayveer/Gcx) decompiler (MIT)
  and have been extended since.
- MGO2 decryption follows the method implemented by **HavenStudio2** of the MGO2 revival community.

## Legal

This is an unofficial fan-made tool. It is not affiliated with, endorsed by or connected to Konami or Kojima
Productions. *Metal Gear*, *Metal Gear Solid*, *Metal Gear Online* and *Metal Gear Arcade* are trademarks of their
respective owners. No game files are bundled; you need your own copies of the games' files.

## License

[MIT](LICENSE)
