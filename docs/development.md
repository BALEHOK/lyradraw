# Development

The [example project](../diagrams/lyradraw.json) doubles as the test fixture. Solid lines show the desktop path. Dashed lines show ideas for a future web version.

## Code layout

- `src/contracts` defines the project format and commands. `src/core` applies commands to a document.
- `src/session` owns the live project, revision, and undo history. The React editor and MCP tools use the same session. Selection, viewport, and drag previews stay in `src/editor`.
- `src/desktop` contains Electron main, preload, and renderer code. The main process supplies file operations to `src/storage` and hosts the local endpoint for `src/mcp`.

The [dependency rules](../.dependency-cruiser.cjs) enforce these boundaries. Integration tests use in-memory files, dialogs, and transports. Playwright covers editor behavior in Chrome and native integration in Electron. See the [build and test commands](../README.md#build-from-source).

## Downloads

The archive build uses the Electron version and runtime checksums from the installed, locked dependency. It strips local ownership and extended attributes from the archives. The Windows download includes the English Chromium locale to fit [GitHub’s file limit](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github). The unpacked Windows build includes all locales.

Regenerate both archives together after changing the version or app code. Check the hashes from the `release` directory with `shasum -a 256 -c SHA256SUMS`. Test extracted copies before publishing.

## Install a local macOS release

Quit LyraDraw and review the [release instructions](../AGENTS.md). Preview the destination and version with `pnpm release --dry-run`.

`pnpm release` increments the patch number from the higher of the project and installed versions. It builds for Apple silicon, verifies the staged app, replaces `/Applications/LyraDraw.app`, and updates `package.json`. The downloads in `release/` are updated separately with `pnpm package:archives`.

- `pnpm release --keep-version` installs the higher version without incrementing it.
- `LYRADRAW_APPLICATIONS_DIR="$HOME/Applications" pnpm release` uses an existing writable folder.

The [packaging script](../scripts/package.mjs) calls `codesign --force --deep --sign -` and verifies the result with `codesign --verify --deep --strict`. The dash selects an [ad hoc signature](https://developer.apple.com/documentation/security/seccodesignatureflags/adhoc). It uses no signing identity. For an identified publisher and normal Gatekeeper checks on downloaded apps, use [Developer ID signing and Apple notarization](https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution). Keep signing credentials outside the repository.
