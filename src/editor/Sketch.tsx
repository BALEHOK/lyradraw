import { createContext, useContext, useMemo, useRef, type PointerEvent } from "react";
import {
  BaseEdge, Handle, Position, getSmoothStepPath, type EdgeProps, type Node, type NodeProps,
} from "@xyflow/react";
import {
  ArrowRight, Boxes, Cable, Cloud, Cpu, FileJson, Globe, HardDrive, Layers,
  Monitor, PenTool, Pencil, SquareStack,
} from "lucide-react";
import rough from "roughjs";
import { HEIGHT, WIDTH, offsets, sides, type Block, type Side } from "../contracts/model";

export const palette = {
  paper: "#fffefa", lilac: "#e7dfff", sky: "#dceeff", mint: "#d5f5e6", sand: "#fff0be", rose: "#ffdfd9",
};
export const blockIcons = { monitor: Monitor, globe: Globe, editor: PenTool, layers: Layers, local: HardDrive,
  cloud: Cloud, engine: Cpu, file: FileJson, cable: Cable };
const generator = rough.generator();
const seed = (key: string) => [...key].reduce((v, char) => (v * 31 + char.charCodeAt(0)) % 2147483647, 31);
const outline = `M 15 2 H ${WIDTH-15} Q ${WIDTH-2} 2 ${WIDTH-2} 15 V ${HEIGHT-15} Q ${WIDTH-2} ${HEIGHT-2} ${WIDTH-15} ${HEIGHT-2} H 15 Q 2 ${HEIGHT-2} 2 ${HEIGHT-15} V 15 Q 2 2 15 2 Z`;

export type SketchNode = Node<Block, "sketch">;
export type BlockField = "label" | "detail";
export const Interaction = createContext<{
  editing?: { id: string; field: BlockField };
  target?: string;
  start: (event: PointerEvent, block: Block, side: Side) => void;
  finish: (block: Block, text?: string) => void;
  select: (block: Block) => void;
  open: (system: string) => void;
} | null>(null);

export function InlineText({ name, value, className, finish }: {
  name: string; value: string; className: string; finish: (text?: string) => void;
}) {
  const done = useRef(false);
  function end(text?: string) {
    if (done.current) return;
    done.current = true;
    finish(text?.trim());
  }
  return <input className={`${className} nodrag nopan`} aria-label={name} autoFocus maxLength={80}
    defaultValue={value} onFocus={e => e.target.select()} onBlur={e => end(e.target.value)}
    onClick={e => e.stopPropagation()} onDoubleClick={e => e.stopPropagation()}
    onKeyDown={e => {
      e.stopPropagation();
      if (e.key === "Enter") end(e.currentTarget.value);
      if (e.key === "Escape") end();
    }}/>;
}

export function SketchBlock({ data: b, selected }: NodeProps<SketchNode>) {
  const interaction = useContext(Interaction)!;
  const background = useMemo(() => generator.toPaths(generator.path(outline, {
    seed: seed(b.id), stroke: b.dashed ? "#68697a" : "#303142", strokeWidth: 1.85,
    roughness: 0.82, bowing: 1.35, fill: palette[b.color], fillStyle: "solid",
    disableMultiStroke: b.dashed,
  })), [b.id, b.dashed, b.color]);
  const Icon = b.icon ? blockIcons[b.icon] : b.system ? Boxes : null;
  const editing = interaction.editing?.id === b.id && interaction.editing.field;
  return <div data-block={b.id} data-system={b.system} data-color={b.color}
    className={`block ${selected ? "chosen" : ""} ${interaction.target === b.id ? "drop" : ""} ${b.dashed ? "future" : ""}`}>
    <svg className="paper" width={WIDTH} height={HEIGHT} aria-hidden="true">
      {background.map((p, i) => <path key={i} {...p} strokeDasharray={b.dashed && p.stroke !== "none" ? "7 6" : undefined} />)}
    </svg>
    {Icon && <Icon className="drawing-icon" size={24} strokeWidth={1.8} />}
    {editing === "label" ? <InlineText className="inline-label" name="Block label" value={b.label}
      finish={text => interaction.finish(b, text)}/> : <div className="block-label" title={b.label} style={{
      fontSize: b.label.length > 38 ? 14 : b.label.length > 19 ? 18 : b.label.length > 13 ? 21 : 24,
    }}>{b.label}</div>}
    {editing === "detail" ? <InlineText className="block-detail inline-detail" name="Block subtext" value={b.detail ?? ""}
      finish={text => interaction.finish(b, text)}/> :
      b.detail && <div className="block-detail" title={b.detail}>{b.detail}</div>}
    {b.system && <button className="system-mark nodrag nopan" title="Open subsystem" aria-label={`Open subsystem of ${b.label}`}
      onClick={e => { e.stopPropagation(); interaction.open(b.system!); }}><SquareStack size={16}/></button>}
    {!editing && <button className="inspect nodrag nopan" aria-label={`Edit ${b.label}`} title="Block options"
      onClick={e => { e.stopPropagation(); interaction.select(b); }}><Pencil size={14}/></button>}
    {sides.map((side, i) => <div key={side}>
      <Handle position={side as Position} id={side} type="source" isConnectable={false} />
      {!editing && <button className={`port ${side} nodrag nopan`} aria-label={`Connect ${side} from ${b.label}`}
        title="Click to add a block or drag to connect" onPointerDown={e => interaction.start(e, b, side)}
        onClick={e => e.stopPropagation()}>
        <ArrowRight size={16} strokeWidth={2.5} style={{ transform: `rotate(${180 + i * 90}deg)` }}/>
      </button>}
    </div>)}
  </div>;
}

function Arrowhead({ end, x, y, side, ink, strokeWidth }: {
  end: "from" | "to"; x: number; y: number; side: Side; ink: string; strokeWidth: number;
}) {
  const [dx, dy] = offsets[side];
  return <path data-arrowhead={end} d={`M ${x+dx*12-dy*6} ${y+dy*12+dx*6} L ${x} ${y} L ${x+dx*12+dy*6} ${y+dy*12-dx*6}`}
    stroke={ink} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" fill="none" />;
}

export function SketchArrow(props: EdgeProps) {
  const { id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, selected, data } = props;
  const heads = data?.heads ?? "to";
  const from = heads === "from" || heads === "both", to = heads === "to" || heads === "both";
  const [sx, sy] = offsets[sourcePosition], [tx, ty] = offsets[targetPosition];
  const x1 = sourceX + sx * (from ? 5 : 0), y1 = sourceY + sy * (from ? 5 : 0);
  const x2 = targetX + tx * (to ? 5 : 0), y2 = targetY + ty * (to ? 5 : 0);
  const future = !!data?.future;
  const ink = selected ? "#7253e8" : future ? "#868698" : "#343545";
  const strokeWidth = selected ? 3 : 2;
  const path = useMemo(() => {
    const [line] = getSmoothStepPath({ sourceX:x1, sourceY:y1, sourcePosition, targetX:x2, targetY:y2,
      targetPosition, borderRadius: 15, offset: 25 });
    return generator.toPaths(generator.path(line, { seed: seed(id), roughness: 0.8, bowing: 1.5,
      disableMultiStroke: true }))[0]?.d ?? line;
  }, [id, x1, y1, sourcePosition, x2, y2, targetPosition]);
  return <>
    <BaseEdge id={id} path={path} interactionWidth={24} style={{ stroke: ink, strokeWidth,
      strokeDasharray: future ? "7 6" : undefined, strokeLinecap: "round" }} />
    {from && <Arrowhead end="from" x={x1} y={y1} side={sourcePosition} ink={ink} strokeWidth={strokeWidth}/>}
    {to && <Arrowhead end="to" x={x2} y={y2} side={targetPosition} ink={ink} strokeWidth={strokeWidth}/>}
  </>;
}
