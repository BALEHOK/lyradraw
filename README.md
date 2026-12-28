# LyraDraw

LyraDraw is a desktop whiteboard for sketching systems. Connect blocks with arrows, group them in frames, and open any block to draw what happens inside it. The whole project lives in one JSON file on your computer. No account required.

![LyraDraw showing its own architecture, from the desktop editor to local storage](docs/images/overview.png)

## Install

Choose your platform below and click **Download raw file** on GitHub. Both downloads are covered by the [LyraDraw license](LICENSE). Compare the archive’s SHA-256 hash with [SHA256SUMS](release/SHA256SUMS) before extracting it. The hash checks the download against this repository. It cannot verify the publisher.

| Download | Installation |
| --- | --- |
| [macOS 13+ · Apple silicon](release/LyraDraw-macOS-arm64.tar.xz) | Extract the archive. Open `LyraDraw-darwin-arm64` and drag `LyraDraw.app` to Applications. |
| [Windows · x64](release/LyraDraw-Windows-x64.tar.xz) | Extract the entire archive, then open `LyraDraw.exe` in `LyraDraw-win32-x64`. Keep the folder together. |

**Signing and testing** · The Mac app is ad hoc signed and hasn’t been notarized by Apple. The Windows build is unsigned and hasn’t been tested on Windows. Your operating system may block these downloads. You can also [build from source](#build-from-source).

<details>
<summary>Verify and extract from the command line</summary>

Run the first command in your downloads folder, compare the result with the checksum above, then run the second command only if they match.

**macOS · Terminal**

```sh
shasum -a 256 LyraDraw-macOS-arm64.tar.xz
tar -xf LyraDraw-macOS-arm64.tar.xz
```

**Windows · PowerShell**

```powershell
Get-FileHash .\LyraDraw-Windows-x64.tar.xz -Algorithm SHA256
tar.exe -xf .\LyraDraw-Windows-x64.tar.xz
```

If your archive utility extracts a `.tar` file first, extract that file too.

</details>

## Explore a diagram

Download [the example project](diagrams/lyradraw.json) and open it with **File → Open**. Click the stacked squares on the pink **Diagram engine** block to explore its internal design. Click **Overview** to return.

![Inside the diagram engine, with the Session block selected and its connection handles visible](docs/images/subsystem.png)

To start your own diagram, double-click the canvas and type a label. Click a side arrow to add a neighbor or drag it to another block. Select **Make system** to give a block a diagram of its own.

The [user guide](docs/usage.md) covers frames, shortcuts, files, and optional access for local AI clients through the Model Context Protocol (MCP). Agent access is off by default.

## Build from source

Install Node.js 22.18 or later and pnpm 12. Run these commands from the project root.

```sh
pnpm install --frozen-lockfile
pnpm exec install-electron
pnpm start
```

`pnpm start` builds and opens the app. Use `pnpm build` to compile without launching.

| Command | Result |
| --- | --- |
| `pnpm package:mac` | Apple silicon app in `dist-packages/LyraDraw-darwin-arm64/`. Requires macOS. |
| `pnpm package:win` | Windows x64 app in `dist-packages/LyraDraw-win32-x64/`. |
| `pnpm package:archives` | Both downloads and checksums in `release/`. Requires macOS and [XZ Utils](https://tukaani.org/xz/). |
| `pnpm check` | Type checks, dependency rules, and integration tests. |
| `pnpm test:ui` | Editor and desktop tests. Requires Google Chrome and Electron. |

See [development notes](docs/development.md) for the architecture and local release process.

## License

LyraDraw is free and source-available under the [Apache License 2.0 with Commons Clause 1.0](LICENSE). You can use it for personal projects and paid work, sell diagrams you create, and modify and share the app for free under those terms.

Selling LyraDraw or charging for hosted access to it requires separate permission. This restriction also covers paid products and services that derive all or a substantial part of their value from LyraDraw’s functionality. Third-party components retain their own licenses.

## Contributing

Bug reports and feature requests are welcome. Before submitting code or documentation, read the [contribution guide](CONTRIBUTING.md) and [Contributor License Agreement](CLA.md).
