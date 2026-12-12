import React, { useEffect, useMemo, useRef, useState } from 'react';
import { matrix, render, toLayerMask, type Layer, type Project } from './document';
import { copy, paint, selectionSize, surface, type Point, type Tool } from './masks';
import { clamp } from './color';

type Props = {
  project: Project;
  active?: Layer;
  tool: Tool;
  brush: number;
  add: boolean;
  zoom: number;
  disabled: boolean;
  zh: boolean;
  commit: (p: Project) => void;
};
const corners = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];
function replace(p: Project, l: Layer) {
  return { ...p, layers: p.layers.map((item) => (item.id === l.id ? l : item)) };
}
export default function Stage({
  project,
  active,
  tool,
  brush,
  add,
  zoom,
  disabled,
  zh,
  commit,
}: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [draft, setDraft] = useState<Project>();
  const drag = useRef<{ pointer: number; points: Point[]; resize: boolean } | undefined>(undefined);
  const p = draft ?? project;
  const base = useMemo(
    () => render({ width: p.width, height: p.height, layers: p.layers, selection: null }, 1100),
    [p.width, p.height, p.layers],
  );
  const [sw, sh] = selectionSize(p.width, p.height);
  useEffect(() => {
    const node = canvas.current;
    if (!node) return;
    node.width = base.width;
    node.height = base.height;
    const ctx = node.getContext('2d')!;
    ctx.drawImage(base, 0, 0);
    if (p.selection) {
      const tint = copy(p.selection);
      tint.globalCompositeOperation = 'source-in';
      tint.fillStyle = 'rgba(10,190,240,.48)';
      tint.fillRect(0, 0, sw, sh);
      ctx.drawImage(tint.canvas, 0, 0, node.width, node.height);
    }
    const current = p.layers.find((l) => l.id === active?.id);
    if (tool === 'move' && current?.visible) {
      const m = matrix(current);
      const points = corners.map((c) => m.transformPoint(c));
      ctx.scale(node.width / p.width, node.height / p.height);
      const px = p.width / Math.max(1, node.clientWidth);
      ctx.lineWidth = px * 1.5;
      ctx.strokeStyle = '#049de2';
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      points.forEach((pt) => ctx.lineTo(pt.x, pt.y));
      ctx.closePath();
      ctx.stroke();
      for (const pt of points) {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 6 * px, 0, 2 * Math.PI);
        ctx.fill();
        ctx.stroke();
      }
    }
  }, [base, active, p, tool, sw, sh, zoom]);

  function point(e: React.PointerEvent<HTMLCanvasElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - box.left) * project.width) / box.width,
      y: ((e.clientY - box.top) * project.height) / box.height,
    };
  }
  function start(e: React.PointerEvent<HTMLCanvasElement>) {
    if (
      disabled ||
      drag.current ||
      e.button !== 0 ||
      (!active && (tool === 'maskErase' || tool === 'move'))
    )
      return;
    const pos = point(e);
    const threshold = (16 * project.width) / Math.max(1, e.currentTarget.clientWidth);
    const resize =
      !!active &&
      corners.some((c) => {
        const pt = matrix(active).transformPoint(c);
        return Math.hypot(pos.x - pt.x, pos.y - pt.y) < threshold;
      });
    drag.current = { pointer: e.pointerId, points: [pos], resize };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function update(e: React.PointerEvent<HTMLCanvasElement>, finish = false) {
    const action = drag.current;
    if (!action || action.pointer !== e.pointerId) return;
    const from = action.points[0],
      to = point(e);
    action.points.push(to);
    let next = project;
    if (tool === 'move' && active) {
      if (action.resize) {
        const local = matrix(active).inverse().transformPoint(to);
        const w = clamp(Math.round(Math.abs((local.x - 0.5) * 2 * active.w)), 1, 16384);
        const h = clamp(
          Math.round(
            e.shiftKey ? (w * active.h) / active.w : Math.abs((local.y - 0.5) * 2 * active.h),
          ),
          1,
          16384,
        );
        next = replace(project, { ...active, w, h });
      } else
        next = replace(project, {
          ...active,
          x: clamp(active.x + to.x - from.x, -32768, 32768),
          y: clamp(active.y + to.y - from.y, -32768, 32768),
        });
    } else {
      const ctx = surface(sw, sh);
      if (project.selection && (tool === 'erase' || (add && tool !== 'maskErase')))
        ctx.drawImage(project.selection, 0, 0);
      ctx.scale(sw / project.width, sh / project.height);
      paint(ctx, action.points, tool, brush, tool === 'erase');
      if (tool === 'maskErase' && active && finish) {
        const eraser = toLayerMask(project, active, ctx.canvas);
        const mask = surface(eraser.width, eraser.height);
        if (active.mask) mask.drawImage(active.mask, 0, 0, eraser.width, eraser.height);
        else {
          mask.fillStyle = '#fff';
          mask.fillRect(0, 0, eraser.width, eraser.height);
        }
        mask.globalCompositeOperation = 'destination-out';
        mask.drawImage(eraser, 0, 0);
        next = replace(project, { ...active, mask: mask.canvas });
      } else next = { ...project, selection: ctx.canvas };
    }
    if (finish) {
      drag.current = undefined;
      setDraft(undefined);
      if (!disabled) commit(next);
    } else setDraft(next);
  }
  return (
    <div className="layer-viewport">
      <canvas
        ref={canvas}
        aria-label={zh ? '圖層畫布' : 'Layer canvas'}
        style={{
          width: zoom + '%',
          maxWidth: (zoom * 0.58 * project.width) / project.height + 'vh',
          cursor: tool === 'move' ? 'move' : 'crosshair',
        }}
        onPointerDown={start}
        onPointerMove={update}
        onPointerUp={(e) => update(e, true)}
        onLostPointerCapture={() => {
          drag.current = undefined;
          setDraft(undefined);
        }}
      />
    </div>
  );
}
