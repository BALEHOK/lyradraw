import { useState, type PointerEvent } from "react";
import { NodeResizer, useReactFlow, useViewport, type Node, type NodeProps, type Rect, type XYPosition } from "@xyflow/react";
import { Ban, Check, Pencil, Square, SquareDashed, Trash2 } from "lucide-react";
import { MIN_FRAME_HEIGHT, MIN_FRAME_WIDTH, colors, type Frame } from "../contracts/model";
import { InlineText, palette } from "./Sketch";

type FramePatch = Partial<Omit<Frame, "id">>;
export type FrameNode = Node<{
  frame: Frame;
  active: boolean;
  editing: boolean;
  finish: (title?: string) => void;
  resize: (bounds: Rect, done: boolean) => void;
}, "frame">;

const borders = { transparent:"#bfc0cb", paper:"#bab9af", lilac:"#a28bd9", sky:"#7aa8d0",
  mint:"#69b599", sand:"#d5ae55", rose:"#d78e84" };

export function CanvasFrame({ data, selected }: NodeProps<FrameNode>) {
  const { frame, active, editing, finish, resize } = data;
  return <div data-frame={frame.id} data-color={frame.color} className={`canvas-frame ${selected ? "chosen" : ""}`}
    style={{ borderColor:borders[frame.color], borderStyle:frame.border,
      background:frame.color === "transparent" ? "transparent" : palette[frame.color] + "80" }}>
    <div className="frame-title" title={frame.title}>
      {editing ? <InlineText className="inline-title" name="Frame title" value={frame.title} finish={finish}/> : frame.title}
    </div>
    <div className="frame-side left"/><div className="frame-side right"/><div className="frame-side bottom"/>
    <NodeResizer isVisible={active && !editing} minWidth={MIN_FRAME_WIDTH} minHeight={MIN_FRAME_HEIGHT}
      onResize={(_, bounds) => resize(bounds, false)} onResizeEnd={(_, bounds) => resize(bounds, true)}/>
  </div>;
}

export function DrawFrame({ create }: { create: (bounds: Rect, click: boolean) => void }) {
  const flow = useReactFlow();
  const { zoom, x, y } = useViewport();
  const [start, setStart] = useState<XYPosition>();
  const [preview, setPreview] = useState<Rect>();
  function point(e: PointerEvent) {
    const p = flow.screenToFlowPosition({ x:e.clientX, y:e.clientY });
    return { x: Math.round(p.x), y: Math.round(p.y) };
  }
  function bounds(a: XYPosition, b: XYPosition) {
    const width = Math.max(MIN_FRAME_WIDTH, Math.abs(a.x - b.x));
    const height = Math.max(MIN_FRAME_HEIGHT, Math.abs(a.y - b.y));
    return { x:b.x < a.x ? a.x - width : a.x, y:b.y < a.y ? a.y - height : a.y, width, height };
  }
  return <div className="draw-frame" onPointerDown={e => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setStart(point(e));
  }} onPointerMove={e => {
    if (start) setPreview(bounds(start, point(e)));
  }} onPointerCancel={() => { setStart(undefined); setPreview(undefined); }}
    onPointerUp={e => {
      if (!start) return;
      const end = point(e);
      const click = Math.hypot(start.x - end.x, start.y - end.y) * zoom < 5;
      setStart(undefined);
      setPreview(undefined);
      create(click ? { x:start.x - 270, y:start.y - 110, width:540, height:220 } : bounds(start, end), click);
    }}>
    {preview && <div className="frame-preview" style={{ left:x + preview.x * zoom, top:y + preview.y * zoom,
      width:preview.width * zoom, height:preview.height * zoom }}/>}
  </div>;
}

export function Swatches({ color, choose }: { color: Frame["color"]; choose: (color: keyof typeof palette) => void }) {
  return colors.map(c => <button className="swatch" key={c} aria-label={c} title={c} aria-pressed={color === c}
    onClick={() => choose(c)}>
    <span style={{background:palette[c]}}>{color === c && <Check size={13}/>}</span></button>);
}

export function FrameOptions({ frame, patch, edit, remove }: {
  frame: Frame; patch: (value: FramePatch) => void; edit: () => void; remove: () => void;
}) {
  return <div className="island format" role="toolbar" aria-label="Frame options">
    <button aria-label="No fill" title="No fill" aria-pressed={frame.color === "transparent"}
      onClick={() => patch({color:"transparent"})}><Ban size={17}/></button>
    <Swatches color={frame.color} choose={color => patch({color})}/>
    <i/>
    {([["solid", Square], ["dashed", SquareDashed], ["none", Ban]] as const).map(([border, Icon]) => {
      const label = { solid:"Solid border", dashed:"Dashed border", none:"No border" }[border];
      return <button key={border} title={label} aria-label={label} aria-pressed={frame.border === border}
        onClick={() => patch({border})}><Icon size={17}/></button>;
    })}
    <i/>
    <button title="Edit frame title" onClick={edit}><Pencil size={16}/>Edit title</button>
    <button className="danger" title="Delete frame" aria-label="Delete frame" onClick={remove}><Trash2 size={17}/></button>
  </div>;
}
