import { useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { useCapture } from "../lib/hitRegions";
import type { DockPosition } from "../types/dotflex";

type Handle = "left" | "right" | "top" | "bottom" | "top-left" | "top-right" | "bottom-left" | "bottom-right";
type Size = { width: number; height: number };

export function StartMenuResizeHandles({ edge, maxWidth, height: preferredHeight, label, onChange, onCommit, onCancel }: {
  edge: DockPosition; maxWidth: number; height: number; label: string;
  onChange: (size: Size) => void; onCommit: (size: Size) => void; onCancel: () => void;
}) {
  const drag = useRef<{ handle: Handle; x: number; y: number; initial: Size; latest: Size; pointer: number; moved: boolean; card: Element | null } | null>(null);
  const [active, setActive] = useState(false);
  useCapture(active);
  const handles: Handle[] = edge === "bottom" ? ["left", "right", "top", "top-left", "top-right"]
    : edge === "top" ? ["left", "right", "bottom", "bottom-left", "bottom-right"]
      : ["left", "right", "top", "bottom", "top-left", "top-right", "bottom-left", "bottom-right"];
  // Jelly wobble once a resize is let go, anchored to the edge the menu grows from.
  const wobble = (card: Element | null) => {
    if (!card || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const transformOrigin = { bottom: "50% 100%", top: "50% 0%", left: "0% 50%", right: "100% 50%" }[edge];
    const at = (x: number, y: number): Keyframe => ({ scale: `${x} ${y}`, transformOrigin });
    card.animate([at(1, 1), at(1.035, 0.95), at(0.975, 1.035), at(1.015, 0.985), at(0.995, 1.005), at(1, 1)], { duration: 520, easing: "ease-in-out" });
  };
  const bound = (width: number, height: number): Size => ({
    width: Math.round(Math.max(Math.min(320, maxWidth), Math.min(maxWidth, 900, width))),
    height: height === 0 ? 0 : Math.round(Math.max(240, Math.min(900, Math.max(240, window.innerHeight - 80), height))),
  });
  const begin = (e: PointerEvent<HTMLDivElement>, handle: Handle) => {
    if (e.button !== 0) return;
    const rect = e.currentTarget.closest("[data-start-menu-card]")?.getBoundingClientRect();
    if (!rect) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const initial = { width: rect.width, height: rect.height };
    drag.current = { card: e.currentTarget.closest("[data-start-menu-card]"), handle, x: e.clientX, y: e.clientY, initial, latest: initial, pointer: e.pointerId, moved: false };
    setActive(true);
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!dx && !dy) return;
    d.moved = true;
    const width = d.initial.width + (d.handle.includes("right") ? dx : d.handle.includes("left") ? -dx : 0);
    const height = d.initial.height + (d.handle.includes("bottom") ? dy : d.handle.includes("top") ? -dy : 0);
    d.latest = bound(width, d.handle.includes("top") || d.handle.includes("bottom") ? height : preferredHeight);
    onChange(d.latest);
  };
  const finish = (cancel: boolean) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    setActive(false);
    if (cancel) onCancel(); else if (d.moved) {
      onCommit(d.latest);
      wobble(d.card);
    }
  };
  return handles.map((handle) => (
    <div key={handle} className={`lb-start-resize lb-start-resize-${handle}`}
      role="separator" aria-label={label} tabIndex={0}
      style={{ touchAction: "none" } as CSSProperties}
      onPointerDown={(e) => begin(e, handle)} onPointerMove={move}
      onPointerUp={() => finish(false)} onPointerCancel={() => finish(true)}
      onLostPointerCapture={() => finish(true)}
      onKeyDown={(e) => {
        const dx = e.key === "ArrowRight" ? 16 : e.key === "ArrowLeft" ? -16 : 0;
        const dy = e.key === "ArrowDown" ? 16 : e.key === "ArrowUp" ? -16 : 0;
        if (!dx && !dy) return;
        const rect = e.currentTarget.closest("[data-start-menu-card]")?.getBoundingClientRect();
        if (!rect) return;
        e.preventDefault();
        onCommit(bound(rect.width + (handle.includes("left") ? -dx : dx), dy ? rect.height + (handle.includes("top") ? -dy : dy) : preferredHeight));
      }}
    />
  ));
}
