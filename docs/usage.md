# Using LyraDraw

Use **⌘** on macOS or **Ctrl** on Windows for the shortcuts below. Press **?** for the in-app guide and **0** to fit the current diagram on screen.

## Blocks and arrows

- Double-click the canvas, type a name, and press **Enter**. Double-click a label to edit it.
- Select a block to change its color, icon, or border. Choose **Edit subtext** for a second line. Clear it and press **Enter** to remove it.
- Hover over a block to reveal its side arrows. Click an arrow to add a neighbor or drag it to an existing block.
- Select a connection to put arrowheads at either end, both ends, or neither. Drag a circular handle to reconnect it. Press **Escape** or drop it on empty space to cancel.

## Frames and systems

A **frame** is a background rectangle. Press **F** and drag to draw one, or click to place a standard frame. Type a title and press **Enter**. Drag the title to move the frame, double-click to rename it, or select its border to resize and style it. Moving or copying a frame leaves its contents in place.

A **system** is a block with a diagram inside it. Select **Make system**, then click the stacked squares in the block’s top right corner. Use the breadcrumbs to return to a parent diagram.

**Delete subsystem** removes all nested contents and keeps the parent block and its arrows. **Delete block** removes those too. Undo either action with **⌘Z** or **Ctrl+Z**.

## Copy and paste

Shift-click blocks to select several, or Shift-click frame titles or borders to select several frames. Use **⌘C**, **⌘X**, and **⌘V** (Ctrl on Windows) to copy, cut, and paste across diagrams.

Pasting blocks preserves their layout, connections to one another, and independent copies of nested diagrams. Cutting drops connections to unselected blocks. Undo restores them.

## Files and privacy

Choose **File → Save** or press **⌘S** or **Ctrl+S** to save every level in one JSON file. You can use a synced folder such as iCloud Drive. Concurrent saves can overwrite changes.

**Open Recent** stores up to ten full paths on this computer and reads the current file from disk. **Clear Recent** removes that list and leaves the files intact. Review diagram text and nested contents before sharing a project.

## Connect an agent

1. Choose **MCP → Read only** to share the open project, including nested diagrams. Choose **Can edit** only if you want the client to change it.
2. In a trusted local MCP client, select **Streamable HTTP**. Copy the endpoint and bearer token from LyraDraw. Keep the token out of screenshots, logs, and project files.
3. The client can call `read_project` and, with edit access, `apply_changes` using the revision it read. Each batch is one undo step. Review the edits and save to keep them.

The server listens on this computer only. A connected client may send project data to its own provider. Choose **Off**, switch projects, or quit to revoke access. Reconnecting requires fresh credentials.
