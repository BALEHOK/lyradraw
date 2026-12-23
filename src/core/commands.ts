import {
  type Command, type Project, type Link, type Diagram, type Side, type Block,
  offsets, opposite, WIDTH, HEIGHT, projectSchema, batchSchema, subsystemIds,
} from "../contracts/model";

function checkConnection(page: Diagram, link: Link) {
  if (page.links.some(e => e !== link && e.from === link.from && e.to === link.to))
    throw new Error("These blocks are already connected.");
}

function connect(page: Diagram, link: Link) {
  checkConnection(page, link);
  page.links.push(link);
}

function deleteSubsystems(project: Project, blocks: Block[]) {
  const children = subsystemIds(project, blocks);
  project.diagrams = project.diagrams.filter(d => !children.has(d.id));
}

function paste(project: Project, page: Diagram, { fragment, x, y }: Extract<Command, {type:"paste"}>) {
  const diagrams = new Map(fragment.diagrams.map(d => [d.id, crypto.randomUUID()]));
  for (const source of fragment.diagrams) {
    const root = source.id === fragment.root;
    const target: Diagram = root ? page : { id: diagrams.get(source.id)!, blocks: [], links: [] };
    if (!root) project.diagrams.push(target);
    // Block IDs are local to a diagram. Even siblings can use the same IDs.
    const ids = new Map(source.blocks.map(b => [b.id, crypto.randomUUID()]));
    const items = [...source.blocks, ...(source.frames ?? [])];
    const dx = root && items.length ? x - Math.min(...items.map(b => b.x)) : 0;
    const dy = root && items.length ? y - Math.min(...items.map(b => b.y)) : 0;
    for (const f of source.frames ?? []) {
      (target.frames ??= []).push({ ...f, id:crypto.randomUUID(), x:f.x + dx, y:f.y + dy });
    }
    for (const b of source.blocks) {
      target.blocks.push({ ...b, id: ids.get(b.id)!, x: b.x + dx, y: b.y + dy,
        system: b.system && diagrams.get(b.system) });
    }
    for (const l of source.links) {
      target.links.push({ ...l, id: crypto.randomUUID(), from: ids.get(l.from)!, to: ids.get(l.to)! });
    }
  }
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

function selectItems<T extends {id:string}>(items: T[], target: string | string[], name: string) {
  const ids = new Set(typeof target === "string" ? [target] : target);
  const selected = items.filter(item => ids.has(item.id));
  if (selected.length !== ids.size) throw new Error(`${name} not found.`);
  return { ids, selected };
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
    case "paste":
      paste(project, page, op);
      return;
    case "moveFrames":
    case "removeFrame": {
      const { ids, selected } = selectItems(page.frames ?? [], op.frame, "Frame");
      if (op.type === "removeFrame") page.frames = page.frames?.filter(f => !ids.has(f.id));
      else for (const f of selected) { f.x += op.dx; f.y += op.dy; }
      return;
    }
    case "move":
    case "remove": {
      const { ids, selected } = selectItems(page.blocks, op.block, "Block");
      if (op.type === "move") {
        for (const b of selected) { b.x += op.dx; b.y += op.dy; }
        return;
      }
      deleteSubsystems(project, selected);
      page.blocks = page.blocks.filter(b => !ids.has(b.id));
      page.links = page.links.filter(l => !ids.has(l.from) && !ids.has(l.to));
      return;
    }
    case "connect":
      connect(page, op.link);
      return;
    case "addFrame":
      (page.frames ??= []).push(op.frame);
      return;
    case "updateFrame": {
      const frame = page.frames?.find(f => f.id === op.frame);
      if (!frame) throw new Error("Frame not found.");
      Object.assign(frame, op.patch);
      return;
    }
    case "setArrowheads":
    case "reconnect": {
      const link = page.links.find(e => e.id === op.link);
      if (!link) throw new Error("Arrow not found.");
      if (op.type === "setArrowheads") {
        link.heads = op.heads;
        return;
      }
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
      if (!block.system) throw new Error("This block is not a system.");
      deleteSubsystems(project, [block]);
      delete block.system;
      break;
  }
}

// Only a fully validated copy becomes visible to the editor or an agent.
export function change(project: Project, commands: Command[]): Project {
  const draft = structuredClone(project);
  for (const command of batchSchema.parse(commands)) apply(draft, command);
  return projectSchema.parse(draft);
}
