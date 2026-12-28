import { useEffect, useState, useRef, useMemo, type PointerEvent as ReactPointerEvent } from "react";
import {
  ReactFlow, ReactFlowProvider, ConnectionMode, Background, BackgroundVariant, ViewportPortal, useReactFlow, useViewport,
  type Viewport, type XYPosition, type Rect,
} from "@xyflow/react";
import { createStore, useStore } from "zustand";
import {
  ChevronDown, ChevronRight, ArrowLeft, MousePointer2, MoveUpRight, Square, Hand, SquareStack,
  Undo2, Redo2, Maximize, Minus, Plus, HelpCircle, FolderOpen, FilePlus2, Save, SaveAll, FilePenLine,
  History, FileJson, Cable, Trash2, Pencil, X, Check, CornerDownRight, Ban, Boxes, Shapes, SquareDashed,
  Frame as FrameIcon, TextCursorInput, ArrowRight, MoveHorizontal,
} from "lucide-react";
import { WIDTH, HEIGHT, icons, offsets, type Block, type Frame, type Link, type Side, type Action, type Command, type EditorBridge,
  type Snapshot, type McpStatus, type Diagram, type Access } from "../contracts/model";
import { SketchBlock, SketchArrow, Interaction, blockIcons, type SketchNode, type BlockField } from "./Sketch";
import { CanvasFrame, DrawFrame, FrameOptions, Swatches, type FrameNode } from "./Frame";
import { copySelection, readSelection, pasteBounds } from "./clipboard";
import { AgentPanel } from "./AgentPanel";
import "@xyflow/react/dist/style.css";
import "@fontsource/handlee/latin-400.css";
import "@fontsource-variable/inter";
import "./editor.css";

type CanvasNode = SketchNode | FrameNode;
const isMac = navigator.platform.startsWith("Mac");
const shortcut = (key: string, shift = false) =>
  (isMac ? (shift ? "⇧⌘" : "⌘") : (shift ? "Ctrl+Shift+" : "Ctrl+")) + key;
const nodeTypes = { sketch: SketchBlock, frame: CanvasFrame };
const edgeTypes = { sketch: SketchArrow };
const tools = [
  ["select", "Select", MousePointer2, "V"], ["pan", "Pan", Hand, "H"],
  ["block", "Block", Square, "B"], ["system", "System", SquareStack, "S"],
  ["arrow", "Connect", MoveUpRight, "C"], ["frame", "Frame", FrameIcon, "F"],
] as const;
type Tool = typeof tools[number][0];
interface ViewState {
  tool: Tool;
  selected: Set<string>;
  link?: string;
  frameIds: Set<string>;
  editing?: BlockField | "title";
  source?: string;
}
type Menu = "file" | "recent" | "help" | "agent" | "rename" | "icons" | undefined;
type Crumb = { id: string; label: string; owner?: Block };
const reset: ViewState = { tool: "select", selected: new Set(), link: undefined, frameIds: new Set(), editing: undefined, source: undefined };
function toggle(ids: Set<string>, id: string) {
  const next = new Set(ids);
  if (!next.delete(id)) next.add(id);
  return next;
}
const fitOptions = { padding: 0.11, maxZoom: 1.2, minZoom: 0.1 };
const message = (err: unknown) => String(err instanceof Error ? err.message : err).replace(/^Error invoking remote method '[^']+': Error: /, "").split("\n")[0];

export function Editor({ bridge, desktop = false }: { bridge: EditorBridge; desktop?: boolean }) {
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [error, setError] = useState("");
  useEffect(() => {
    const accept = (next: Snapshot) => setSnapshot(prev => prev && next.revision <= prev.revision ? prev : next);
    const unsubscribe = bridge.subscribe(accept);
    bridge.load().then(accept).catch(e => setError(message(e)));
    return unsubscribe;
  }, [bridge]);
  if (!snapshot) return <main className="loading">{error || "Opening LyraDraw…"}</main>;
  return <Notebook key={snapshot.project.id} state={snapshot} bridge={bridge} desktop={desktop} />;
}

type EditorProps = { state: Snapshot; bridge: EditorBridge; desktop: boolean };
function Notebook({ state, bridge, desktop }: EditorProps) {
  const [trail, setTrail] = useState<string[]>([]);
  const views = useRef(new Map<string, Viewport>());
  const { project } = state;
  const crumbs: Crumb[] = [{ id: project.root, label: project.title }];
  let diagram = project.diagrams.find(d => d.id === project.root)!;
  for (const child of trail) {
    const block = diagram.blocks.find(b => b.system === child);
    const next = project.diagrams.find(d => d.id === child);
    if (!block || !next) break;
    crumbs.push({ id: child, label: block.label, owner: block });
    diagram = next;
  }
  return <ReactFlowProvider key={diagram.id}>
    <Canvas {...{state, bridge, desktop, diagram, crumbs}} viewport={views.current.get(diagram.id)}
      remember={viewport => views.current.set(diagram.id, viewport)}
      navigate={next => setTrail(next)} />
  </ReactFlowProvider>;
}

function Canvas({ state, bridge, desktop, diagram, crumbs, viewport, remember, navigate }: EditorProps & {
  diagram: Diagram; crumbs: Crumb[]; viewport?: Viewport;
  remember: (view: Viewport) => void; navigate: (ids: string[]) => void;
}) {
  const { project } = state;
  const [store] = useState(() => createStore<ViewState>(() => reset));
  const { tool, selected, editing, source, link, frameIds } = useStore(store);
  const update = store.setState;
  const flow = useReactFlow<CanvasNode>();
  const { zoom } = useViewport();
  const frames = diagram.frames ?? [];
  const selectedFrames = frames.filter(f => frameIds.has(f.id));
  const frame = selectedFrames.length === 1 ? selectedFrames[0] : undefined;
  const [resizing, setResizing] = useState<Rect>();
  const [fitOnOpen] = useState(() => !viewport && diagram.blocks.length + frames.length > 0);
  const [menu, setMenu] = useState<Menu>();
  const [mcp, setMcp] = useState<McpStatus>({ access: "off" });
  const [toast, setToast] = useState("");
  const [drag, setDrag] = useState<Map<string, XYPosition>>();
  const [wire, setWire] = useState<{ start: XYPosition; end: XYPosition; target?: string; movingLink?: string }>();
  const [title, setTitle] = useState(project.title);
  const noticeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const cancelWire = useRef<() => void>(undefined);
  const blocks = useMemo(() => new Map(diagram.blocks.map(b => [b.id, b])), [diagram]);
  const selection = diagram.blocks.filter(b => selected.has(b.id));
  const active = selection.length === 1 ? selection[0] : undefined;
  const CurrentIcon = active?.icon ? blockIcons[active.icon] : active?.system ? Boxes : Shapes;
  const arrow = link ? diagram.links.find(l => l.id === link) : undefined;
  const owner = crumbs.at(-1)?.owner;
  const trail = crumbs.slice(1).map(c => c.id);

  function notify(text: string) {
    setToast(text);
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setToast(""), 3200);
  }
  async function configure(access?: Access) {
    try { setMcp(await bridge.mcp(access)); } catch (e) { notify(message(e)); }
  }
  useEffect(() => {
    void configure();
    return () => { clearTimeout(noticeTimer.current); cancelWire.current?.(); };
  }, [bridge]);
  useEffect(() => {
    if (!menu) return;
    function outside(e: PointerEvent) {
      if (!(e.target as Element).closest(".panel,[data-menu]")) setMenu(undefined);
    }
    window.addEventListener("pointerdown", outside);
    return () => window.removeEventListener("pointerdown", outside);
  }, [menu]);

  async function dispatch(...ops: Command[]) {
    try { return await bridge.dispatch(ops, state.revision); }
    catch (error) { notify(message(error)); }
  }
  async function action(op: Action) {
    setMenu(undefined);
    try {
      const next = await bridge.action(op);
      if (next.revision === state.revision || op === "clearRecent") return;
      if (op === "save" || op === "saveAs") notify("Saved " + next.fileName);
      else update(reset);
      if (op === "new" || op === "open" || typeof op === "object") {
        navigate([]);
        void configure();
      }
    } catch (e) { notify(message(e)); }
  }
  function enter(path: string[]) {
    remember(flow.getViewport());
    navigate(path);
  }
  function selectTool(tool: Tool) {
    setMenu(undefined);
    update({ ...reset, tool });
  }
  function selectBlock(block: Block) {
    update({ ...reset, selected: new Set([block.id]) });
  }
  function selectFrame(id: string, shift = false) {
    update({ ...reset, frameIds: shift ? toggle(frameIds, id) : new Set([id]) });
  }
  function editFrame(id: string) {
    update({ ...reset, frameIds:new Set([id]), editing:"title" });
  }
  function editBlock(id: string, editing: BlockField = "label") {
    update({ ...reset, selected: new Set([id]), editing });
  }
  function styleBlock<K extends "color" | "icon" | "dashed">(key: K, value: Block[K]) {
    setMenu(undefined);
    if (!active || active[key] === value || (key === "dashed" && !active.dashed && !value)) return;
    void dispatch({type:"update", diagram:diagram.id, block:active.id, patch:{[key]:value}});
  }
  function finish(block: Block, text?: string) {
    update({ editing: undefined });
    if (text === undefined || !editing || editing === "title" || (editing === "label" && !text)) return;
    if (text !== (block[editing] ?? "")) void dispatch({ type:"update", diagram:diagram.id,
      block:block.id, patch:{[editing]:text || undefined} });
  }
  async function createFrame(bounds: Rect, click: boolean) {
    const frame: Frame = { ...bounds, id:crypto.randomUUID(), title:"Frame", color:"transparent", border:"solid" };
    if (await dispatch({ type:"addFrame", diagram:diagram.id, frame })) {
      editFrame(frame.id);
      if (click) reveal(frame);
    }
  }
  function patchFrame(f: Frame, patch: Partial<Omit<Frame, "id">>) {
    if ((Object.keys(patch) as (keyof typeof patch)[]).some(key => f[key] !== patch[key]))
      void dispatch({ type:"updateFrame", diagram:diagram.id, frame:f.id, patch });
  }
  function reveal({ x, y, width = WIDTH, height = HEIGHT }: XYPosition & {width?: number; height?: number}) {
    const min = flow.flowToScreenPosition({ x, y });
    const max = flow.flowToScreenPosition({ x: x + width, y: y + height });
    const margin = trail.length ? 140 : 120;
    if (min.x < 42 || min.y < margin || max.x > innerWidth - 42 || max.y > innerHeight - margin) {
      const fit = Math.min(zoom, (innerWidth - 84) / width, (innerHeight - 2 * margin) / height);
      void flow.setCenter(x + width / 2, y + height / 2, { zoom: Math.max(0.1, fit), duration: 200 });
    }
  }
  async function add(point: XYPosition, system = false) {
    const id = crypto.randomUUID();
    const block: Block = { id, label: system ? "System" : "Block", color: "paper",
      x: Math.round(point.x - WIDTH / 2), y: Math.round(point.y - HEIGHT / 2) };
    const ops: Command[] = [{ type: "add", diagram: diagram.id, block }];
    if (system) ops.push({ type: "system", diagram: diagram.id, block: id, child: crypto.randomUUID() });
    if (await dispatch(...ops)) { editBlock(id); reveal(block); }
  }
  async function extend(block: Block, side: Side) {
    const newId = crypto.randomUUID();
    const next = await dispatch({ type: "extend", diagram: diagram.id, block: block.id, side, newId, label: "Block" });
    const added = next?.project.diagrams.find(d => d.id === diagram.id)?.blocks.find(b => b.id === newId);
    if (added) { editBlock(newId); reveal(added); }
  }
  function sideToward(a: Block, b: XYPosition): Side {
    const dx = b.x - a.x - WIDTH / 2, dy = b.y - a.y - HEIGHT / 2;
    return Math.abs(dx) / WIDTH > Math.abs(dy) / HEIGHT ? dx > 0 ? "right" : "left" : dy > 0 ? "bottom" : "top";
  }
  const center = (b: Block) => ({ x: b.x + WIDTH / 2, y: b.y + HEIGHT / 2 });
  function connect(a: Block, b: Block, side?: Side, targetSide?: Side) {
    if (a.id === b.id) return;
    const id = crypto.randomUUID();
    void dispatch({ type: "connect", diagram: diagram.id,
      link: { id, from: a.id, to: b.id, fromSide: side ?? sideToward(a, center(b)), toSide: targetSide ?? sideToward(b, center(a)) } });
    update(reset);
  }
  function anchor(block: Block, side: Side, gap = 0) {
    const [dx, dy] = offsets[side];
    return { x: block.x + (1 + dx) * WIDTH / 2 + dx * gap, y: block.y + (1 + dy) * HEIGHT / 2 + dy * gap };
  }
  function start(event: ReactPointerEvent, block: Block, side: Side, moving?: "from" | "to") {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    cancelWire.current?.();
    const start = flow.flowToScreenPosition(anchor(block, side));
    const origin = { x: event.clientX, y: event.clientY };
    let dragged = false;
    function hit(e: PointerEvent) {
      const id = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-block]")?.dataset.block;
      const target = id && id !== block.id ? blocks.get(id) : undefined;
      if (!target) return;
      const point = flow.screenToFlowPosition({ x: e.clientX, y: e.clientY });
      const dropSide = Math.hypot(point.x - center(target).x, point.y - center(target).y) > 18
        ? sideToward(target, point) : sideToward(target, center(block));
      return { target, dropSide };
    }
    const moved = (e: PointerEvent) => Math.hypot(e.clientX - origin.x, e.clientY - origin.y) > 5;
    function move(e: PointerEvent) {
      dragged ||= moved(e);
      if (!dragged) return;
      const drop = hit(e);
      const end = drop ? flow.flowToScreenPosition(anchor(drop.target, drop.dropSide)) : { x: e.clientX, y: e.clientY };
      setWire({ start, end, target: drop?.target.id, movingLink: moving ? arrow?.id : undefined });
    }
    function up(e: PointerEvent) {
      clear();
      if (!dragged && !moved(e)) {
        if (!moving) void extend(block, side);
        return;
      }
      const drop = hit(e);
      if (!drop) return;
      const { target, dropSide } = drop;
      if (moving && arrow) {
        if (target.id === arrow[moving] && dropSide === (moving === "from" ? arrow.fromSide : arrow.toSide)) return;
        void dispatch({ type:"reconnect", diagram:diagram.id, link:arrow.id, end:moving, block:target.id, side:dropSide });
      } else {
        connect(block, target, side, dropSide);
      }
    }
    function clear() {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", clear);
      window.removeEventListener("blur", clear);
      cancelWire.current = undefined;
      setWire(undefined);
    }
    cancelWire.current = clear;
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", clear);
    window.addEventListener("blur", clear);
  }
  async function deleteSubsystem(block: Block, parentId: string) {
    if (!window.confirm(`Delete the subsystem inside “${block.label}” and all its contents? The block and its arrows will stay. You can undo this change.`)) return;
    const next = await dispatch({ type:"deleteSubsystem", diagram:parentId, block:block.id });
    if (next && parentId !== diagram.id) navigate(trail.slice(0, -1));
  }
  async function remove(cut = false) {
    if (!cut && selection.some(b => b.system) &&
      !window.confirm("Remove the selected blocks and all their subsystem contents? You can undo this change.")) return;
    if (selection.length) {
      if (!await dispatch({ type: "remove", diagram: diagram.id, block: selection.map(b => b.id) })) return;
    }
    else if (link) await dispatch({ type: "disconnect", diagram: diagram.id, link });
    else if (selectedFrames.length) {
      if (!await dispatch({ type:"removeFrame", diagram:diagram.id, frame:selectedFrames.map(f => f.id) })) return;
    }
    update(reset);
  }
  async function paste(data: DataTransfer) {
    const copied = readSelection(data);
    if (!copied) return;
    const { fragment, root } = copied;
    const center = flow.screenToFlowPosition({ x: innerWidth / 2, y: innerHeight / 2 });
    const bounds = pasteBounds(diagram, root, center);
    const next = await dispatch({ type:"paste", diagram:diagram.id, fragment, x:bounds.x, y:bounds.y });
    if (!next) return;
    const page = next.project.diagrams.find(d => d.id === diagram.id)!;
    const addedFrames = page.frames?.slice(frames.length) ?? [];
    const addedBlocks = page.blocks.slice(diagram.blocks.length);
    update({ ...reset, selected:new Set(addedBlocks.map(b => b.id)), frameIds:new Set(addedFrames.map(f => f.id)) });
    reveal(bounds);
  }
  function blockClick(block: Block, shift: boolean) {
    if (editing || tool === "pan") return;
    if (tool === "arrow") {
      const other = source && blocks.get(source);
      if (other) connect(other, block);
      else update({ source: block.id });
    } else if (shift) {
      update({ ...reset, selected: toggle(selected, block.id) });
    } else selectBlock(block);
  }
  function chooseFile(op: Action | "rename" | "recent") {
    if (op === "recent") { setMenu("recent"); return; }
    if (op === "rename") { setTitle(project.title); setMenu("rename"); }
    else void action(op);
  }
  useEffect(() => {
    return bridge.onAction?.(op => {
      if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
      void action(op);
    });
  });
  useEffect(() => {
    function clipboard(e: ClipboardEvent) {
      if (!e.clipboardData || e.defaultPrevented || editing ||
        (e.target instanceof Element && e.target.closest("input,textarea,[contenteditable]"))) return;
      if (e.type === "paste") {
        e.preventDefault();
        void paste(e.clipboardData).catch(() => notify("Could not paste this selection."));
      } else if (selection.length || selectedFrames.length) {
        e.preventDefault();
        copySelection(e.clipboardData, project, diagram, selected, selectedFrames);
        if (e.type === "cut") void remove(true);
      }
    }
    const events = ["copy", "cut", "paste"] as const;
    for (const name of events) window.addEventListener(name, clipboard);
    return () => { for (const name of events) window.removeEventListener(name, clipboard); };
  });
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "Enter" && e.target instanceof HTMLButtonElement) return;
      const k = e.key.toLowerCase();
      if (e.metaKey || e.ctrlKey) {
        const cmd = ({ s: e.shiftKey ? "saveAs" : "save", o: "open", n: "new", z: e.shiftKey ? "redo" : "undo" } as const)[k as "s"|"o"|"n"|"z"];
        if (k === "a") {
          e.preventDefault();
          if (selectedFrames.length || !blocks.size) update({ ...reset, frameIds:new Set(frames.map(f => f.id)) });
          else update({ ...reset, selected:new Set(blocks.keys()) });
        }
        else if (cmd && (!bridge.onAction || k === "z")) { e.preventDefault(); void action(cmd); }
        return;
      }
      if (e.key === "Escape" && menu === "icons") setMenu(undefined);
      else if (e.key === "Escape") { cancelWire.current?.(); selectTool("select"); }
      else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); void remove(); }
      else if ((e.key === "Enter" || e.key === "F2") && active) editBlock(active.id);
      else if ((e.key === "Enter" || e.key === "F2") && frame) update({editing:"title"});
      else if (e.key === "0") void flow.fitView(fitOptions);
      else if (e.key === "?") setMenu("help");
      else if (e.key === "ArrowLeft" && e.altKey && trail.length) enter(trail.slice(0, -1));
      else {
        const match = tools.find(t => t[3].toLowerCase() === k);
        if (match) selectTool(match[0]);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const nodes: CanvasNode[] = diagram.blocks.map(b => ({
    type: "sketch", id: b.id, data: b, width: WIDTH, height: HEIGHT,
    position: drag?.get(b.id) ?? { x: b.x, y: b.y },
    selected: selected.has(b.id) || source === b.id, ariaLabel: b.label,
  }));
  for (const f of frames) {
    const id = "frame:" + f.id;
    const active = f === frame;
    const bounds = active && resizing ? resizing : f;
    nodes.push({
      id, type:"frame", width:bounds.width, height:bounds.height, position:drag?.get(id) ?? {x:bounds.x, y:bounds.y},
      selected:frameIds.has(f.id), style:{ zIndex:-1, pointerEvents:"none" }, ariaLabel:f.title || "Frame",
      data:{ frame:f, active, editing:active && editing === "title",
        finish(title) {
          update({ editing:undefined });
          if (title !== undefined) patchFrame(f, { title });
        },
        resize({x, y, width, height}, done) {
          const rect = { x:Math.round(x), y:Math.round(y), width:Math.round(width), height:Math.round(height) };
          setResizing(done ? undefined : rect);
          if (done) patchFrame(f, rect);
        },
      },
    });
  }
  const edges = diagram.links.map(l => ({
    type: "sketch", id: l.id, source: l.from, target: l.to, sourceHandle: l.fromSide, targetHandle: l.toSide,
    selected: link === l.id, data: { heads:l.heads, future: blocks.get(l.from)?.dashed || blocks.get(l.to)?.dashed },
    className: wire?.movingLink === l.id ? "moving" : undefined,
  }));
  const hint = tool === "block" || tool === "system" ? "Click the canvas to place a " + tool :
    tool === "frame" ? "Drag around an area or click to place a frame" :
    tool === "arrow" ? source ? "Choose the destination block" : "Choose the first block" :
    tool === "pan" ? "Drag to pan · V to select" : "";

  return <main className={`workspace tool-${tool} ${desktop && isMac ? "desktop" : ""}`}>
    <Interaction.Provider value={{ editing:active && editing && editing !== "title" ? {id:active.id,field:editing} : undefined,
      target: wire?.target, start, finish, select: selectBlock,
      open: system => enter([...trail, system]) }}>
      <ReactFlow<CanvasNode> nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes}
        defaultViewport={viewport} fitView={fitOnOpen} fitViewOptions={fitOptions}
        minZoom={0.1} maxZoom={2.5} nodesDraggable={tool === "select"} nodesConnectable={false}
        connectionMode={ConnectionMode.Loose} elementsSelectable={false} deleteKeyCode={null}
        panOnDrag={tool === "pan" || tool === "select" ? true : [1]} panOnScroll zoomOnDoubleClick={false}
        onMoveEnd={(_, view) => remember(view)}
        onNodeClick={(e, n) => {
          if (n.type === "frame") selectFrame(n.data.frame.id, e.shiftKey);
          else blockClick(n.data, e.shiftKey);
        }}
        onNodeContextMenu={(e,n) => {
          e.preventDefault();
          if (n.type === "frame") selectFrame(n.data.frame.id);
          else selectBlock(n.data);
        }}
        onNodeDoubleClick={(e, n) => {
          if (tool !== "select") return;
          if (n.type === "frame") editFrame(n.data.frame.id);
          else editBlock(n.id, (e.target as Element).closest(".block-detail") ? "detail" : "label");
        }}
        onNodeDragStart={(_, n) => {
          if (n.type === "frame") {
            if (!frameIds.has(n.data.frame.id)) selectFrame(n.data.frame.id);
          } else if (!selected.has(n.id)) selectBlock(n.data);
        }}
        onNodeDrag={(_, __, nodes) => setDrag(new Map(nodes.map(n => [n.id, n.position])))}
        onNodeDragStop={(_, n, nodes) => {
          setDrag(undefined);
          const origin = n.type === "frame" ? n.data.frame : n.data;
          const dx = Math.round(n.position.x - origin.x), dy = Math.round(n.position.y - origin.y);
          if (!dx && !dy) return;
          if (n.type === "frame") {
            const ids = nodes.filter(node => node.type === "frame").map(node => node.data.frame.id);
            void dispatch({ type:"moveFrames", diagram:diagram.id, frame:ids, dx, dy });
          } else {
            const ids = nodes.filter(node => node.type === "sketch").map(node => node.id);
            void dispatch({ type:"move", diagram:diagram.id, block:ids, dx, dy });
          }
        }}
        onEdgeClick={(_, e) => update({ ...reset, link: e.id })}
        onPaneClick={e => {
          if (tool === "block" || tool === "system")
            void add(flow.screenToFlowPosition({ x: e.clientX, y: e.clientY }), tool === "system");
          else if (tool !== "pan") update(reset);
        }}
        onDoubleClick={e => {
          if ((e.target as Element).classList.contains("react-flow__pane") && tool === "select")
            void add(flow.screenToFlowPosition({ x: e.clientX, y: e.clientY }));
        }}>
        <Background variant={BackgroundVariant.Dots} color="#d1d1df" gap={23} size={1.15} />
        {arrow && !wire && <ViewportPortal>
          {(["from", "to"] as const).map(end => {
            const from = end === "from";
            const fixed = blocks.get(from ? arrow.to : arrow.from)!;
            const heads = arrow.heads ?? "to";
            const point = anchor(blocks.get(arrow[end])!, from ? arrow.fromSide : arrow.toSide,
              heads === end || heads === "both" ? 31 : 18);
            const label = from ? "Move arrow start" : "Move arrow end";
            return <button key={end} className="endpoint nodrag nopan" aria-label={label} title={label}
              style={{ left:point.x, top:point.y }}
              onPointerDown={e => start(e, fixed, from ? arrow.toSide : arrow.fromSide, end)} />;
          })}
        </ViewportPortal>}
      </ReactFlow>
    </Interaction.Provider>
    {tool === "frame" && <DrawFrame create={createFrame}/>}
    {!nodes.length && tool !== "frame" && <div className="empty">
      <SquareStack size={34}/><h2>{trail.length ? "Inside " + crumbs.at(-1)?.label : "Start a diagram"}</h2>
      <p>Double-click anywhere or press B to add a block.</p>
      <button className="primary" onClick={() => add(flow.screenToFlowPosition({ x: innerWidth/2, y: innerHeight/2 }))}><Plus size={17}/>Add block</button>
    </div>}
    {wire && <svg className="wire"><line x1={wire.start.x} y1={wire.start.y} x2={wire.end.x} y2={wire.end.y} />
      <circle cx={wire.end.x} cy={wire.end.y} r={5} /></svg>}
    <header>
      <div className="island project">
        <button data-menu aria-label="Project menu" title="Project menu" onClick={() => setMenu(menu === "file" || menu === "recent" ? undefined : "file")}>
          <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="3">
            <path d="M9 5 5 24Q4 28 8 27L26 24M8 24 20 12 26 24" />
            <circle cx="9" cy="5" r="3" fill="currentColor"/><circle cx="20" cy="12" r="3" fill="white"/>
            <circle cx="26" cy="24" r="3" fill="currentColor"/>
          </svg>
          <strong>LyraDraw</strong><ChevronDown size={14}/>
        </button>
        <i/>
        <button className="title" aria-label="Rename project" title="Rename project" onClick={() => chooseFile("rename")}>
          <span>{project.title}</span>{state.dirty && <b aria-label="Unsaved changes"/>}
        </button>
      </div>
      <div className="island tools" role="toolbar" aria-label="Drawing tools">
        {tools.map(([key, name, Icon, shortcut]) => <button key={key} aria-label={name} aria-pressed={tool === key}
          title={`${name} (${shortcut})`} onClick={() => selectTool(key)}><Icon size={20}/><kbd>{shortcut}</kbd></button>)}
      </div>
      <div className="actions">
        <button data-menu className="island agents-button" title="Agent access" onClick={() => setMenu(menu === "agent" ? undefined : "agent")}>
          <Cable size={18}/>MCP{mcp.access !== "off" && <b/>}
        </button>
        <button className="primary" onClick={() => action("save")} title={`Save (${shortcut("S")})`}><Save size={17}/>Save</button>
      </div>
    </header>
    {trail.length > 0 && <nav className="island crumbs">
      <button title="Back" aria-label="Back" onClick={() => enter(trail.slice(0,-1))}><ArrowLeft size={17}/></button>
      {crumbs.map((c, i) => <button key={c.id} disabled={i === crumbs.length-1}
        onClick={() => enter(trail.slice(0,i))}>{i > 0 && <ChevronRight size={14}/>}<span>{i === 0 ? "Overview" : c.label}</span></button>)}
      {owner && <><i/><button className="danger" onClick={() => deleteSubsystem(owner, crumbs.at(-2)!.id)}>
        <Trash2 size={15}/>Delete subsystem</button></>}
    </nav>}
    {menu === "file" && <div className="panel file-menu" role="menu">
      {([
        ["new", "New project", FilePlus2, shortcut("N")], ["open", "Open JSON…", FolderOpen, shortcut("O")],
        ["recent", "Open Recent", History, ""],
        ["save", "Save", Save, shortcut("S")], ["saveAs", "Save as…", SaveAll, shortcut("S", true)],
        ["rename", "Rename project", FilePenLine, ""],
      ] as const).map(([key,label,Icon,keybind]) =>
        <button role="menuitem" key={key} disabled={key === "recent" && !state.recentFiles.length}
          onClick={() => chooseFile(key)}><Icon size={17}/>{label}<kbd>{key === "recent" ? <ChevronRight size={15}/> : keybind}</kbd></button>)}
    </div>}
    {menu === "recent" && <div className="panel file-menu recent-menu" role="menu" aria-label="Recent files">
      <button role="menuitem" onClick={() => setMenu("file")}><ArrowLeft size={17}/>Open Recent</button>
      {state.recentFiles.map(path => {
        const slash = Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\"));
        return <button role="menuitem" key={path} title={path} onClick={() => action({type:"openRecent", path})}>
          <FileJson size={17}/><span>{path.slice(slash + 1)}{slash >= 0 && <small><bdi dir="ltr">{path.slice(0, slash) || "/"}</bdi></small>}</span>
        </button>;
      })}
      <button role="menuitem" onClick={() => action("clearRecent")}><X size={17}/>Clear Recent</button>
    </div>}
    {menu === "rename" && <form className="panel rename" onSubmit={e => {
      e.preventDefault(); if (!title.trim()) return; setMenu(undefined);
      if (title.trim() !== project.title) void dispatch({type:"rename", title});
    }}>
      <label htmlFor="title">Project name</label>
      <div className="row"><input id="title" value={title} autoFocus onFocus={e => e.target.select()} maxLength={80}
        onChange={e => setTitle(e.target.value)} onKeyDown={e => { if (e.key === "Escape") setMenu(undefined); }} />
        <button className="primary" aria-label="Rename"><Check size={17}/></button></div>
    </form>}
    {menu === "agent" && <AgentPanel status={mcp} configure={configure} close={() => setMenu(undefined)} />}
    <footer>
      <div className="island zoom">
        <button title="Zoom out" aria-label="Zoom out" onClick={() => flow.zoomOut()}><Minus size={16}/></button>
        <button title="Actual size" onClick={() => flow.zoomTo(1)}>{Math.round(zoom*100)}%</button>
        <button title="Zoom in" aria-label="Zoom in" onClick={() => flow.zoomIn()}><Plus size={16}/></button>
        <i/><button title="Fit to screen (0)" aria-label="Fit to screen" onClick={() => flow.fitView(fitOptions)}><Maximize size={16}/></button>
      </div>
      <div className="island">
        <button aria-label="Undo" title={`Undo (${shortcut("Z")})`} disabled={!state.canUndo} onClick={() => action("undo")}><Undo2 size={18}/></button>
        <button aria-label="Redo" title={`Redo (${shortcut("Z", true)})`} disabled={!state.canRedo} onClick={() => action("redo")}><Redo2 size={18}/></button>
      </div>
    </footer>
    {active && !editing && <div className="island format" role="toolbar" aria-label="Block options">
      <Swatches color={active.color} choose={color => styleBlock("color", color)}/>
      <i/>
      <div className="icon-picker">
        <button data-menu aria-label="Block icon" title="Block icon" aria-expanded={menu === "icons"}
          onClick={() => setMenu(menu === "icons" ? undefined : "icons")}><CurrentIcon size={17}/><ChevronDown size={13}/></button>
        {menu === "icons" && <div className="panel icon-grid" role="group" aria-label="Choose block icon">
          <button aria-pressed={!active.icon} title={active.system ? "Default system icon" : "No icon"}
            aria-label={active.system ? "Default system icon" : "No icon"} onClick={() => styleBlock("icon", undefined)}>
            {active.system ? <Boxes size={18}/> : <Ban size={18}/>}
          </button>
          {icons.map(name => {
            const Icon = blockIcons[name];
            const label = name[0].toUpperCase() + name.slice(1);
            return <button key={name} aria-label={label} title={label} aria-pressed={active.icon === name}
              onClick={() => styleBlock("icon", name)}><Icon size={18}/></button>;
          })}
        </div>}
      </div>
      <button aria-label="Solid border" title="Solid border" aria-pressed={!active.dashed}
        onClick={() => styleBlock("dashed", false)}><Square size={17}/></button>
      <button aria-label="Dashed border" title="Dashed border" aria-pressed={!!active.dashed}
        onClick={() => styleBlock("dashed", true)}><SquareDashed size={17}/></button>
      <i/>
      <button aria-label="Edit label" title="Edit label" onClick={() => editBlock(active.id)}><Pencil size={17}/></button>
      <button aria-label="Edit subtext" title="Edit subtext" onClick={() => editBlock(active.id, "detail")}><TextCursorInput size={17}/></button>
      {active.system ?
        <button className="danger" onClick={() => deleteSubsystem(active, diagram.id)}><SquareStack size={16}/>Delete subsystem</button>
      : <button title="Mark as system" onClick={() =>
        dispatch({type:"system", diagram:diagram.id, block:active.id, child:crypto.randomUUID()})}>
        <SquareStack size={16}/>Make system</button>}
      <i/><button className="danger" aria-label="Delete block" title="Delete block" onClick={() => remove()}><Trash2 size={17}/></button>
    </div>}
    {(selection.length > 1 || selectedFrames.length > 1) && <div className="island format">
      <span className="move-tip">{selectedFrames.length ? `${selectedFrames.length} frames` : `${selection.length} blocks`} selected</span><i/>
      <button className="danger" onClick={() => remove()}><Trash2 size={16}/>Delete {selectedFrames.length ? "frames" : "blocks"}</button>
    </div>}
    {frame && !editing && <FrameOptions frame={frame} patch={patch => patchFrame(frame, patch)}
      edit={() => update({editing:"title"})} remove={() => remove()}/>}
    {arrow && <div className="island format" role="toolbar" aria-label="Arrow options">
      <ArrowOptions arrow={arrow} from={blocks.get(arrow.from)!} to={blocks.get(arrow.to)!}
        change={heads => dispatch({type:"setArrowheads",diagram:diagram.id,link:arrow.id,heads})}/>
      <i/>
      <span className="move-tip">Drag either end to reconnect</span><i/>
      <button className="danger" onClick={() => remove()}><Trash2 size={16}/>Delete arrow</button></div>}
    {hint && <span className="hint">{hint}</span>}
    <button data-menu className="island help-button" aria-label="Help" title="Quick guide (?)"
      onClick={() => setMenu(menu === "help" ? undefined : "help")}><HelpCircle size={19}/></button>
    {menu === "help" && <aside className="panel help">
      <div className="row"><strong>Quick guide</strong><button className="end" aria-label="Close" onClick={() => setMenu(undefined)}><X size={16}/></button></div>
      <p>Double-click the canvas to add a block. Double-click a label or subtext to edit it.</p>
      <p>Hover over a block. Click a side arrow to add a neighbor or drag it to another block.</p>
      <p>Click a connection to choose its arrowheads or drag either end to reconnect.</p>
      <p>Press <b>F</b> and drag to draw a frame. Shift-click frame titles to select several. Moving or copying frames leaves blocks in place.</p>
      <p>Click a block to change its color, icon or border. Shift-click to select more blocks.</p>
      <p>Choose <b>Make system</b>. Click the stacked squares in the block’s top right corner to enter.</p>
      <p>Choose <b>Delete subsystem</b> to clear its contents and keep the block and its arrows.</p>
      <div className="row"><CornerDownRight size={16}/>Back to parent<kbd>{isMac ? "⌥ ←" : "Alt+←"}</kbd></div>
      <div className="row">Cut / Copy / Paste<kbd>{shortcut("X")} / {shortcut("C")} / {shortcut("V")}</kbd></div>
      <div className="row">Fit to screen<kbd>0</kbd></div>
      <div className="row">Undo / Redo<kbd>{shortcut("Z")} / {shortcut("Z", true)}</kbd></div>
    </aside>}
    {toast && <div role="status" className="toast">{toast}</div>}
  </main>;
}

function ArrowOptions({ arrow, from, to, change }: {
  arrow: Link; from: Block; to: Block; change: (heads: NonNullable<Link["heads"]>) => void;
}) {
  // Keep each head attached to its endpoint even if the blocks swap places.
  const vertical = Math.abs(to.y - from.y) > Math.abs(to.x - from.x);
  const reversed = vertical ? from.y > to.y : from.x > to.x;
  const current = arrow.heads ?? "to";
  return ([
    ["none", "None", Minus],
    [reversed ? "to" : "from", vertical ? "Up" : "Left", ArrowLeft],
    [reversed ? "from" : "to", vertical ? "Down" : "Right", ArrowRight],
    ["both", "Both", MoveHorizontal],
  ] as const).map(([heads, label, Icon]) => <button key={heads} aria-label={label} aria-pressed={current === heads}
    title={heads === "none" ? "Line without arrows" : heads === "both" ? "Both ends" :
      label + " · " + (heads === "from" ? from.label : to.label)}
    onClick={() => { if (current !== heads) change(heads); }}>
    <Icon size={19} style={{ transform:vertical ? "rotate(90deg)" : undefined }}/>
  </button>);
}
