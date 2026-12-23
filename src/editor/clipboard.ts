import { HEIGHT, WIDTH, projectSchema, subsystemIds, type Diagram, type Frame, type Project } from "../contracts/model";

const format = "application/x-lyradraw+json";

export function copySelection(data: DataTransfer, project: Project, diagram: Diagram, selected: Set<string>, frames: Frame[]) {
  // Frames have no children. Only a block selection can carry links or subsystems.
  const root: Diagram = frames.length ? { id: diagram.id, blocks: [], links: [], frames } : {
    id: diagram.id,
    blocks: diagram.blocks.filter(b => selected.has(b.id)),
    links: diagram.links.filter(l => selected.has(l.from) && selected.has(l.to)),
  };
  const children = subsystemIds(project, root.blocks);
  const fragment: Project = {
    version: 1, id: crypto.randomUUID(), title: "Selection", root: diagram.id,
    diagrams: [root, ...project.diagrams.filter(d => children.has(d.id))],
  };
  data.setData(format, JSON.stringify(fragment));
  const labels = frames.length ? frames.map(f => f.title) : root.blocks.map(b => b.label);
  data.setData("text/plain", labels.join("\n"));
}

export function readSelection(data: DataTransfer) {
  const raw = data.getData(format);
  if (!raw) return;
  const fragment = projectSchema.parse(JSON.parse(raw));
  const root = fragment.diagrams.find(d => d.id === fragment.root)!;
  if (root.blocks.length || root.frames?.length) return { fragment, root };
}

function rectangles(diagram: Diagram, includeFrames: boolean) {
  const blocks = diagram.blocks.map(({x, y}) => ({ x, y, width:WIDTH, height:HEIGHT }));
  return includeFrames ? [...blocks, ...(diagram.frames ?? [])] : blocks;
}

// Look for space around the viewport center, keeping the selection's layout intact.
export function pasteBounds(diagram: Diagram, root: Diagram, center: { x: number; y: number }) {
  const items = rectangles(root, true);
  const width = Math.max(...items.map(b => b.x + b.width)) - Math.min(...items.map(b => b.x));
  const height = Math.max(...items.map(b => b.y + b.height)) - Math.min(...items.map(b => b.y));
  const occupied = rectangles(diagram, !!root.frames?.length);
  const left = Math.round(center.x - width / 2), top = Math.round(center.y - height / 2);
  for (let step = 0; ; step++) {
    for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
      const x = left + dx * step * (WIDTH + 48), y = top + dy * step * (HEIGHT + 48);
      if (!occupied.some(b => b.x + b.width + 20 > x && b.x < x + width + 20 &&
        b.y + b.height + 20 > y && b.y < y + height + 20)) return { x, y, width, height };
    }
  }
}
