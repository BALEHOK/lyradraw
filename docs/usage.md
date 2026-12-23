# Using LyraDraw

LyraDraw starts with a blank diagram. Use the **LyraDraw** menu or the macOS **File** menu to open a JSON file or create a new project. The [architecture diagram](../diagrams/lyradraw.json) opens and saves like any other project.

**Open Recent** lists the last ten files opened or saved on this Mac, newest first. Choose a file to read its current contents from disk. **Clear Recent** removes the history without deleting files.

- Double-click the canvas to add a block. Type its name and press Enter.
- Select a block and choose **Edit subtext** to add a second line. Double-click existing subtext to edit it. Clear the field and press Enter to remove it.
- Hover over a block. Click a side arrow to add a neighbor or drag it to an existing block.
- Click a connection to choose a plain line, an arrow toward either block, or arrows at both ends. Drag either circular handle to reconnect. Press Escape or drop on empty space to cancel.
- Choose **Frame** (**F**) and drag a rectangle around an area, or click to place a standard frame. Type a title and press Enter. Drag the title to move the frame, double-click it to rename, or select it to resize and change the fill or border. Blocks and arrows stay independent.
- Click a frame title or border, then Shift-click other frames to select more. Use **⌘C** or **⌘X** and **⌘V** to copy or move the frames here or into another diagram. Blocks and arrows inside stay where they are.
- Click a block to select it. Use the bottom toolbar to change its color, choose a **Block icon**, or switch between solid and dashed borders.
- Choose **Make system** to give a block its own diagram. Click the stacked squares in the block’s top right corner to enter. Use the breadcrumbs to go back.
- Shift-click to add or remove blocks from the selection. Press **⌘C** to copy or **⌘X** to cut, then **⌘V** to paste here or in another diagram. Pasting keeps the layout, arrows between selected blocks, and independent copies of their subsystems. Cutting removes arrows to unselected blocks. Undo restores them.
- Choose **Delete subsystem** beside the breadcrumbs or in the parent block’s options to remove all nested contents and keep the block and its arrows. To remove the block too, select it and choose **Delete block**. Either deletion can be undone with **⌘Z**.
- Press **0** to fit the diagram or **?** for more shortcuts.
- Press **⌘S** to save all levels in one JSON file. For iCloud, choose an iCloud Drive folder. Concurrent saves can overwrite changes.

## Connect an agent

Choose **MCP** and enable **Read only** or **Can edit**. In a local MCP client, select Streamable HTTP. Copy the endpoint and bearer token from LyraDraw. Keep the token private.

An agent can call `read_project` and, with edit access, `apply_changes` using the revision it read. Each batch is one undo step. Save the project to keep changes.

Access ends when you turn it off, replace the project, or quit. Copy the new credentials when reconnecting.

## Development

Use Node 22.18+ and pnpm. Install with `pnpm install`. Run `pnpm exec install-electron` if the Electron runtime is missing.

- `pnpm start` builds and opens the desktop app.
- `pnpm check` runs type, architecture and in-memory integration checks.
- `pnpm test:ui` builds and tests the editor in Google Chrome and Electron.
- `pnpm package:mac` creates an Apple Silicon build under `release/`.

## Release locally on macOS

Quit LyraDraw, then run `pnpm release` from the project root. It increments the patch number of the higher version in `package.json` or the installed app. It builds for Apple Silicon, signs the app for local use, verifies the copy and replaces `/Applications/LyraDraw.app`. The script updates `package.json` after installation and leaves a build under `release/`. It makes no Git commits or App Store uploads.

- `pnpm release --dry-run` previews the version and destination without building or installing.
- `pnpm release --keep-version` rebuilds and installs the higher version without incrementing it.
- `LYRADRAW_APPLICATIONS_DIR="$HOME/Applications" pnpm release` targets an existing folder you can write to.
