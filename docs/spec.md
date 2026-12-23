# LyraDraw specification

- Start on macOS with Electron and TypeScript. No sign-in.
- Sketch labeled blocks with optional editable subtext in Excalidraw’s style.
- Draw resizable background frames with a title, fill and border. Cut, copy and paste selected frames independently of the blocks and arrows inside.
- Show a line or arrowheads at either or both ends of a connection.
- Hover to reveal one arrow per side. Click to add a connected block in that direction. Drag to connect existing blocks.
- Click a block to select it and change its color, icon or border. Shift-click to select multiple blocks.
- Mark any block as a system. Click its corner icon to enter its diagram. Back returns to the parent.
- Cut, copy and paste blocks within or across diagrams, including nested systems and arrows between selected blocks.
- Save one JSON file per project anywhere, including iCloud Drive. Open the current version. Last save wins.
- Support reading and editing through a built-in MCP server for Codex, ChatGPT, and other clients.
