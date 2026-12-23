import { z } from "zod";

export const sides = ["left", "top", "right", "bottom"] as const;
export const colors = ["paper", "lilac", "sky", "mint", "sand", "rose"] as const;
export const icons = ["monitor", "globe", "editor", "layers", "local", "cloud", "engine", "file", "cable"] as const;
export const WIDTH = 206;
export const HEIGHT = 112;
export const offsets = {
  left: [-1, 0], top: [0, -1], right: [1, 0], bottom: [0, 1],
} as const;
export const opposite = { left: "right", right: "left", top: "bottom", bottom: "top" } as const;

const id = z.string().regex(/^[a-zA-Z0-9_-]{1,96}$/);
const coordinate = z.number().finite().min(-1_000_000).max(1_000_000);
const label = z.string().trim().min(1).max(80);
const block = z.strictObject({
  id, label, x: coordinate, y: coordinate, color: z.enum(colors),
  detail: z.string().max(80).optional(), system: id.optional(),
  icon: z.enum(icons).optional(), dashed: z.boolean().optional(),
});
const heads = z.enum(["none", "from", "to", "both"]);
const link = z.strictObject({
  id, from: id, to: id, fromSide: z.enum(sides), toSide: z.enum(sides),
  heads: heads.optional(),
});
export const MIN_FRAME_WIDTH = 120;
export const MIN_FRAME_HEIGHT = 64;
const frame = z.strictObject({
  id, title: z.string().max(80), x: coordinate, y: coordinate,
  width: coordinate.min(MIN_FRAME_WIDTH), height: coordinate.min(MIN_FRAME_HEIGHT),
  color: z.enum(["transparent", ...colors]), border: z.enum(["solid", "dashed", "none"]),
});
const diagram = z.strictObject({
  id, blocks: z.array(block).max(5000), links: z.array(link).max(15000),
  frames: z.array(frame).max(5000).optional(),
});
export const projectSchema = z.strictObject({
  version: z.literal(1), id, title: label, root: id,
  diagrams: z.array(diagram).min(1).max(1000),
}).superRefine((p, ctx) => {
  const invalid = (message: string) => ctx.addIssue({ code: "custom", message });
  const diagrams = new Map(p.diagrams.map(d => [d.id, d]));
  if (diagrams.size !== p.diagrams.length) invalid("Duplicate diagram ID");
  const visited = new Set<string>();
  const pending = [p.root];
  while (pending.length) {
    const current = pending.pop()!;
    const page = diagrams.get(current);
    if (!page || visited.has(current)) {
      invalid("Missing diagram or repeated subsystem");
      return;
    }
    visited.add(current);
    const ids = new Set(page.blocks.map(b => b.id));
    if (ids.size !== page.blocks.length) invalid("Duplicate block ID");
    if (new Set(page.links.map(e => e.id)).size !== page.links.length) invalid("Duplicate arrow ID");
    if (page.frames && new Set(page.frames.map(f => f.id)).size !== page.frames.length) invalid("Duplicate frame ID");
    for (const b of page.blocks) if (b.system) pending.push(b.system);
    for (const edge of page.links) {
      if (!ids.has(edge.from) || !ids.has(edge.to) || edge.from === edge.to)
        invalid("Invalid arrow endpoints");
    }
  }
  if (visited.size !== diagrams.size) invalid("Unreachable subsystem");
});

const target = { diagram: id, block: id };
const selection = z.union([id, z.array(id).min(1).max(5000)]);
const delta = { dx: z.number().finite(), dy: z.number().finite() };
export const commandSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("rename"), title: label }),
  z.strictObject({ type: z.literal("add"), diagram: id, block: block.omit({ system: true }) }),
  z.strictObject({ type: z.literal("paste"), diagram: id, fragment: projectSchema, x: coordinate, y: coordinate }),
  z.strictObject({ type: z.literal("update"), ...target, patch: block.omit({ id: true, system: true }).partial() }),
  z.strictObject({ type: z.literal("extend"), ...target, side: z.enum(sides), newId: id, label }),
  z.strictObject({ type: z.literal("connect"), diagram: id, link }),
  z.strictObject({ type: z.literal("setArrowheads"), diagram: id, link: id, heads }),
  z.strictObject({ type: z.literal("addFrame"), diagram: id, frame }),
  z.strictObject({ type: z.literal("updateFrame"), diagram: id, frame: id, patch: frame.omit({ id:true }).partial() }),
  z.strictObject({ type: z.literal("removeFrame"), diagram: id, frame: selection }),
  z.strictObject({ type: z.literal("moveFrames"), diagram: id, frame: selection, ...delta }),
  z.strictObject({ type: z.literal("reconnect"), ...target, link: id, end: z.enum(["from", "to"]), side: z.enum(sides) }),
  z.strictObject({ type: z.literal("system"), ...target, child: id }),
  z.strictObject({ type: z.literal("unmark"), ...target }),
  z.strictObject({ type: z.literal("deleteSubsystem"), ...target }),
  z.strictObject({ type: z.literal("move"), diagram: id, block: selection, ...delta }),
  z.strictObject({ type: z.literal("remove"), diagram: id, block: selection }),
  z.strictObject({ type: z.literal("disconnect"), diagram: id, link: id }),
]);
export const batchSchema = z.array(commandSchema).min(1).max(200);

export type Project = z.infer<typeof projectSchema>;
export type Diagram = z.infer<typeof diagram>;
export type Block = z.infer<typeof block>;
export type Link = z.infer<typeof link>;
export type Frame = z.infer<typeof frame>;
export type Side = typeof sides[number];
export type Command = z.infer<typeof commandSchema>;

export function subsystemIds(project: Project, blocks: Block[]) {
  const index = new Map(project.diagrams.map(d => [d.id, d]));
  const ids = new Set<string>();
  for (const block of blocks) if (block.system) ids.add(block.system);
  for (const id of ids) {
    for (const child of index.get(id)?.blocks ?? []) if (child.system) ids.add(child.system);
  }
  return ids;
}

export interface Snapshot {
  project: Project;
  revision: number;
  dirty: boolean;
  canUndo: boolean;
  canRedo: boolean;
  fileName?: string;
  recentFiles: readonly string[];
}
export interface DocumentSession {
  snapshot(): Snapshot;
  dispatch(commands: Command[], revision: number): Snapshot;
  subscribe(listener: (state: Snapshot) => void): () => void;
}
export interface ProjectFiles {
  open(path?: string): Promise<{ path: string; project: Project } | undefined>;
  save(project: Project, path?: string): Promise<string | undefined>;
  confirmDiscard(): Promise<boolean>;
}
export type Action = "new" | "open" | "save" | "saveAs" | "undo" | "redo" | "clearRecent"
  | { type: "openRecent"; path: string };
export type Access = "off" | "read" | "edit";
export type McpStatus = { access: "off" } | { access: "read" | "edit"; url: string; token: string };
export interface EditorBridge {
  load(): Promise<Snapshot>;
  onAction?(listener: (action: Action) => void): () => void;
  subscribe(listener: (state: Snapshot) => void): () => void;
  dispatch(commands: Command[], revision: number): Promise<Snapshot>;
  action(action: Action): Promise<Snapshot>;
  mcp(access?: Access): Promise<McpStatus>;
}
