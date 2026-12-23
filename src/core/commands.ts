import {
  type Command, type Project, type Link, type Diagram, type Side, type Block,
  offsets, opposite, WIDTH, HEIGHT, projectSchema, batchSchema,
} from "../contracts/model";

function checkConnection(page: Diagram, link: Link) {
  if (page.links.some(e => e !== link && e.from === link.from && e.to === link.to))
    throw new Error("These blocks are already connected.");
}

function connect(page: Diagram, link: Link) {
  checkConnection(page, link);
  page.links.push(link);
}

function deleteSubsystem(project: Project, block: Block) {
  if (!block.system) throw new Error("This block is not a system.");
  const children = new Set([block.system]);
  const index = new Map(project.diagrams.map(d => [d.id, d]));
  for (const key of children) {
    for (const child of index.get(key)?.blocks ?? []) if (child.system) children.add(child.system);
  }
  project.diagrams = project.diagrams.filter(d => !children.has(d.id));
  delete block.system;
}

function extend(page: Diagram, block: Block, side: Side, id: string, label: string) {
  const [dx, dy] = offsets[side];
  let { x, y } = block;
  do {
    x += dx * (WIDTH + 90);
    y += dy * (HEIGHT + 76);
  } while (page.blocks.some(b => Math.abs(b.x - x) < WIDTH + 16 && Math.abs(b.y - y) < HEIGHT + 16));
  page.blocks.push({ id, x, y, label, color: block.color });
  connect(page, { id: crypto.randomUUID(), from: block.id, to: id, fromSide: side, toSide: opposite[side] });
}

function apply(project: Project, op: Command) {
  if (op.type === "rename") {
    project.title = op.title;
    return;
  }
  const page = project.diagrams.find(d => d.id === op.diagram);
  if (!page) throw new Error("Diagram not found.");
  switch (op.type) {
    case "add":
      page.blocks.push(op.block);
      return;
    case "connect":
      connect(page, op.link);
      return;
    case "reconnect": {
      const link = page.links.find(e => e.id === op.link);
      if (!link) throw new Error("Arrow not found.");
      link[op.end] = op.block;
      link[op.end === "from" ? "fromSide" : "toSide"] = op.side;
      checkConnection(page, link);
      return;
    }
    case "disconnect":
      if (!page.links.some(e => e.id === op.link)) throw new Error("Arrow not found.");
      page.links = page.links.filter(e => e.id !== op.link);
      return;
  }
  const block = page.blocks.find(b => b.id === op.block);
  if (!block) throw new Error("Block not found.");
  switch (op.type) {
    case "extend":
      extend(page, block, op.side, op.newId, op.label);
      break;
    case "update":
      Object.assign(block, op.patch);
      break;
    case "system":
      if (block.system) throw new Error("This block is already a system.");
      block.system = op.child;
      project.diagrams.push({ id: op.child, blocks: [], links: [] });
      break;
    case "unmark":
    case "deleteSubsystem":
      if (op.type === "unmark" && project.diagrams.find(d => d.id === block.system)?.blocks.length)
        throw new Error("Empty the subsystem before unmarking it.");
      deleteSubsystem(project, block);
      break;
    case "remove": {
      if (block.system) deleteSubsystem(project, block);
      page.blocks = page.blocks.filter(b => b.id !== op.block);
      page.links = page.links.filter(l => l.from !== op.block && l.to !== op.block);
    }
  }
}

// Only a fully validated copy becomes visible to the editor or an agent.
export function change(project: Project, commands: Command[]): Project {
  const draft = structuredClone(project);
  for (const command of batchSchema.parse(commands)) apply(draft, command);
  return projectSchema.parse(draft);
}
