import { type Block, type Link, type Project, projectSchema } from "../contracts/model";

export function blank(): Project {
  return {
    version: 1, id: crypto.randomUUID(), title: "Untitled diagram", root: "overview",
    diagrams: [{ id: "overview", blocks: [], links: [] }],
  };
}

function block(id: string, label: string, x: number, y: number, color: Block["color"],
               icon: Block["icon"], detail: string, system?: string, dashed = false): Block {
  return { id, label, x, y, color, icon, detail, system, dashed };
}
function arrow(from: string, to: string, fromSide: Link["fromSide"] = "right", toSide: Link["toSide"] = "left"): Link {
  return { id: from + "-" + to, from, to, fromSide, toSide };
}

export function example(): Project {
  return projectSchema.parse({
    ...blank(), title: "LyraDraw architecture",
    diagrams: [
      {
        id: "overview",
        blocks: [
          block("desktop", "Desktop", 0, 0, "sky", "monitor", "Electron"),
          block("web", "Web", 0, 360, "paper", "globe", "Browser · Future", undefined, true),
          block("editor", "Shared editor", 310, 180, "lilac", "editor", "React + React Flow"),
          block("session", "Document session", 620, 180, "sand", "layers", "Commands + history"),
          block("local", "Local session", 930, 0, "mint", "local", "Electron IPC"),
          block("hosted", "Hosted session", 930, 360, "paper", "cloud", "HTTP + WebSocket · Future", undefined, true),
          block("engine", "Diagram engine", 1240, 0, "rose", "engine", "Local MCP + JSON files", "local-engine"),
          block("server", "Diagram engine", 1240, 360, "paper", "engine", "Hosted MCP + storage", "hosted-engine", true),
        ],
        links: [
          arrow("desktop", "editor", "right", "top"), arrow("web", "editor", "right", "bottom"),
          arrow("editor", "session"), arrow("session", "local", "top"), arrow("session", "hosted", "bottom"),
          arrow("local", "engine"), arrow("hosted", "server"),
        ],
      },
      ...["local", "hosted"].map(mode => ({
        id: mode + "-engine",
        blocks: [
          block("mcp", mode === "local" ? "Local MCP" : "Hosted MCP", 0, 116, "lilac", "cable", "Agent tools"),
          block("session", "Session", 316, 116, "mint", "layers", "Commands + history"),
          block("core", "Diagram core", 632, 0, "rose", "engine", "Blocks + arrows"),
          block("storage", mode === "local" ? "JSON files" : "Server storage", 632, 232, "sky", "file", "Project data"),
        ],
        links: [arrow("mcp", "session"), arrow("session", "core", "top"), arrow("session", "storage", "bottom")],
      })),
    ],
  });
}
