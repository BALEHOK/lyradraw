# Using LyraDraw

LyraDraw starts with a blank diagram. Use the **LyraDraw** menu or the macOS **File** menu to open a JSON file or create a new project. The [architecture diagram](../diagrams/lyradraw.json) opens and saves like any other project.

**Open Recent** lists the last ten files opened or saved on this Mac, newest first. Choose a file to read its current contents from disk. **Clear Recent** removes the history without deleting files.

- Double-click the canvas to add a block. Type its name and press Enter.
- Hover over a block. Click a side arrow to add a neighbor or drag it to an existing block.
- Click an arrow, then drag either circular handle to a different block or side. Press Escape or drop on empty space to cancel.
- Select a block and choose **Make system**. Click the system to enter. Shift-click to select it. Use the breadcrumbs to go back.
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
