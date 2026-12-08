# Contributing to GCLC

Thank you for helping improve the Metal Gear GCLC/GCX compiler and decompiler.

## Development setup

1. Install Node.js 18 or later.
2. Clone the repository and open a terminal in its folder.
3. Run the test suite. There are no third-party packages to install:

   ```sh
   npm test
   ```

The command-line entry point is `bin/gcx.js`. Windows users can run `gcx.cmd`; Unix users can run `./gcx`.

## Testing changes

All contributions affecting parsing, compilation or the CLI should include tests. The suites are:

- `test/test-mgs3.js`: synthetic MGS3, MGS4 and Peace Walker dialect/round-trip tests.
- `test/test-cli.js`: standalone command-line behavior, output and error handling.
- `test/test-name-sources.js`: bundled, local and explicitly selected name files.

For a real-file compatibility check, use your own GCX files:

```sh
node bin/gcx.js verify path/to/scenerio.gcx
```

A successful change must preserve byte-exact output for unedited files unless it intentionally fixes a documented
format issue. Include before/after behavior and the relevant dialect in the pull request description.

## Project layout

- `lib/gcx.js`: binary container and bytecode reader/writer.
- `lib/gcltext.js`: GCL text parser, emitter and compiler.
- `lib/project.js`: project files, name sources and high-level operations.
- `lib/mgo2crypt.js`: MGO2 encryption support.
- `bin/gcx.js`: command-line interface.
- `data/`: dictionary and command-label data.

Keep the runtime dependency-free unless a new dependency provides a substantial benefit. Use CommonJS and the
existing two-space JavaScript style.

## Game files and research data

Do not commit commercial game archives, executable code, full GCX files or other copyrighted game assets. Tests
should generate synthetic fixtures in memory or temporary directories. Small technical notes, format documentation,
hash-name lists and reproduction instructions are welcome.

## Pull requests

- Keep each pull request focused on one fix or feature.
- Update `README.md` and `CHANGELOG.md` when user-visible behavior changes.
- Run `npm test` and `git diff --check` before submitting.
- Explain which games/dialects and real files, if any, were used for verification.

By contributing, you agree that your contribution is licensed under the repository's MIT license.
