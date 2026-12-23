import { HEIGHT, WIDTH, projectSchema, subsystemIds, type Diagram, type Project } from "../contracts/model";

const format = "application/x-lyradraw+json";

export function copyBlocks(data: DataTransfer, project: Project, diagram: Diagram, selected: Set<string>) {
  const blocks = diagram.blocks.filter(b => selected.has(b.id));
  const links = diagram.links.filter(l => selected.has(l.from) && selected.has(l.to));
  const children = subsystemIds(project, blocks);
  const fragment: Project = {
    version: 1, id: crypto.randomUUID(), title: "Selection", root: diagram.id,
    diagrams: [{ id: diagram.id, blocks, links }, ...project.diagrams.filter(d => children.has(d.id))],
  };
  data.setData(format, JSON.stringify(fragment));
  data.setData("text/plain", blocks.map(b => b.label).join("\n"));
}

export function readBlocks(data: DataTransfer) {
  const raw = data.getData(format);
  if (!raw) return;
  const fragment = projectSchema.parse(JSON.parse(raw));
  const root = fragment.diagrams.find(d => d.id === fragment.root)!;
  if (root.blocks.length) return { fragment, root };
}

// Look for space around the viewport center, keeping the selection's layout intact.
export function pasteBounds(diagram: Diagram, root: Diagram, center: { x: number; y: number }) {
  const xs = root.blocks.map(b => b.x), ys = root.blocks.map(b => b.y);
  const width = Math.max(...xs) - Math.min(...xs) + WIDTH;
  const height = Math.max(...ys) - Math.min(...ys) + HEIGHT;
  const left = Math.round(center.x - width / 2), top = Math.round(center.y - height / 2);
  for (let step = 0; ; step++) {
    for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
      const x = left + dx * step * (WIDTH + 48), y = top + dy * step * (HEIGHT + 48);
      if (!diagram.blocks.some(b => b.x + WIDTH + 20 > x && b.x < x + width + 20 &&
        b.y + HEIGHT + 20 > y && b.y < y + height + 20)) return { x, y, width, height };
    }
  }
}
