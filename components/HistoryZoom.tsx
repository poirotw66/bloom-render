import React, { useRef, useState } from 'react';
import { UI_BTN_SECONDARY } from '../utils/uiClasses';

import CompareSlider from './CompareSlider';
interface Props {
  original?: string;
  src: string;
  zh: boolean;
  previous?: () => void;
  next?: () => void;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const distance = (touches: React.TouchList) =>
  Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);
const initial = { zoom: 1, x: 0, y: 0 };

export default function HistoryZoom({ src, zh, previous, next, original }: Props) {
  const [compare, toggle] = useState(false);
  const [view, setView] = useState(initial);
  const gesture = useRef({ ...initial, startX: 0, startY: 0, distance: 0 });
  function zoom(factor: number) {
    const zoom = clamp(factor, 1, 6);
    setView({ zoom, x: 0, y: 0 });
  }
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 justify-center">
        {original && (
          <button
            type="button"
            className={UI_BTN_SECONDARY}
            aria-pressed={compare}
            onClick={() => toggle(!compare)}
          >
            {compare ? (zh ? '返回縮放' : 'Back to zoom') : zh ? '原圖對照' : 'Compare original'}
          </button>
        )}
        {!compare && (
          <>
            <button
              className={UI_BTN_SECONDARY}
              aria-label={zh ? '縮小' : 'Zoom out'}
              disabled={view.zoom <= 1}
              onClick={() => zoom(view.zoom / 1.5)}
            >
              −
            </button>
            <button
              className={UI_BTN_SECONDARY}
              aria-label={zh ? '重設縮放' : 'Reset zoom'}
              onClick={() => setView(initial)}
            >
              {Math.round(view.zoom * 100)}%
            </button>
            <button
              className={UI_BTN_SECONDARY}
              aria-label={zh ? '放大' : 'Zoom in'}
              disabled={view.zoom >= 6}
              onClick={() => zoom(view.zoom * 1.5)}
            >
              +
            </button>
          </>
        )}
      </div>
      {compare && original ? (
        <CompareSlider
          originalUrl={original}
          currentUrl={src}
          imageClassName="max-w-full max-h-[68dvh] object-contain"
        />
      ) : (
        <div
          className="overflow-hidden touch-none select-none"
          onDoubleClick={() => zoom(view.zoom === 1 ? 2 : 1)}
          onTouchStart={(e) => {
            const touch = e.touches[0];
            gesture.current = {
              ...view,
              startX: touch.clientX,
              startY: touch.clientY,
              distance: e.touches.length === 2 ? distance(e.touches) : 0,
            };
          }}
          onTouchMove={(e) => {
            const start = gesture.current;
            if (e.touches.length === 2 && start.distance) {
              zoom((start.zoom * distance(e.touches)) / start.distance);
            } else if (e.touches.length === 1 && !start.distance && view.zoom > 1) {
              const dx = ((view.zoom - 1) * e.currentTarget.clientWidth) / 2;
              const dy = ((view.zoom - 1) * e.currentTarget.clientHeight) / 2;
              setView({
                ...view,
                x: clamp(start.x + e.touches[0].clientX - start.startX, -dx, dx),
                y: clamp(start.y + e.touches[0].clientY - start.startY, -dy, dy),
              });
            }
          }}
          onTouchEnd={(e) => {
            const start = gesture.current;
            if (e.touches.length || view.zoom > 1 || start.distance) return;
            const dx = e.changedTouches[0].clientX - start.startX;
            const dy = e.changedTouches[0].clientY - start.startY;
            if (Math.abs(dx) > Math.max(50, Math.abs(dy) * 1.5)) (dx > 0 ? previous : next)?.();
          }}
        >
          <img
            draggable={false}
            className="w-full h-[65dvh] object-contain"
            alt={zh ? '生成結果' : 'Generated result'}
            src={src}
            style={{
              transform: 'translate(' + view.x + 'px,' + view.y + 'px) scale(' + view.zoom + ')',
            }}
          />
        </div>
      )}
    </>
  );
}
