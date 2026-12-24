// Shared visual primitives for widgets.

import { Component, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle } from "lucide-react";
import { useHitRegion } from "../lib/hitRegions";
import { ipc } from "../lib/ipc";
import { useHub } from "../engine/DataHub";
import { clamp } from "../lib/format";
import { noteAction } from "../lib/reportErrors";
import type { Span } from "../types/dotflex";

export function spanCss(span: Span): CSSProperties {
  const units = span === "1x1" ? 1 : span === "2x1" ? 2 : span === "3x1" ? 3 : 0;
  const height = "calc(var(--lb-height) - 2 * var(--lb-padding))";
  if (!units) return { height };
  return { width: `calc(var(--lb-unit) * ${units} + var(--lb-gap) * ${units - 1})`, height };
}

/**
 * Top-left of a `w`×`h` card opening beside `r` on the screen-centre side of a left / right dock,
 * vertically centred on it and clamped to the window (nothing clips off-screen).
 */
export function placeBeside(r: DOMRect, w: number, h: number, position: "left" | "right", gap = 10): { left: number; top: number } {
  const left = position === "left" ? r.right + gap : r.left - gap - w;
  return {
    left: clamp(left, 8, window.innerWidth - w - 8),
    top: clamp(r.top + r.height / 2 - h / 2, 8, window.innerHeight - h - 8),
  };
}

export function WidgetCard(props: {
  span: Span;
  children: ReactNode;
  onClick?: () => void;
  keyboardAccessible?: boolean;
  onWheel?: (e: React.WheelEvent) => void;
  className?: string;
  title?: string;
  cardRef?: RefObject<HTMLDivElement | null>;
  padded?: boolean;
  alert?: "warn" | "critical" | null;
  /** 1x1 only: the capsule hugs its content (`icon` = 4px 7px, `value` = icon + value, 4px 8px) instead of a full unit. */
  fit?: "icon" | "value";
}) {
  const { span, children, onClick, onWheel, className = "", title, cardRef, padded = true, alert } = props;
  const fit = span === "1x1" ? props.fit : undefined;
  return (
    <div
      ref={cardRef}
      title={title}
      onClick={onClick}
      role={props.keyboardAccessible ? "button" : undefined}
      tabIndex={props.keyboardAccessible ? 0 : undefined}
      onKeyDown={props.keyboardAccessible ? (e) => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick?.(); }
      } : undefined}
      onWheel={onWheel}
      data-alert={alert ?? undefined}
      data-fit={fit}
      className={`lb-card relative flex shrink-0 items-center overflow-hidden ${padded && !fit ? "px-2.5" : ""} ${className}`}
      style={fit ? { height: spanCss(span).height } : spanCss(span)}
    >
      {children}
    </div>
  );
}

type BoundaryProps = { span: Span; resetKey: unknown; children: ReactNode };

/** A widget that throws while rendering becomes a warning tile (right-click still removes it); React would unmount the whole dock. */
class Boundary extends Component<BoundaryProps, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidUpdate(prev: BoundaryProps) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <WidgetCard span={this.props.span} title={this.state.error.message} className="justify-center">
        <AlertTriangle size={15} strokeWidth={2.4} style={{ color: "var(--lb-amber)" }} />
      </WidgetCard>
    );
  }
}

export function WidgetBoundary(props: { span: Span; children: ReactNode }) {
  // A settings change is what usually fixes a broken widget (a bad time zone): it retries then.
  const settings = useHub((s) => s.settings);
  return (
    <Boundary span={props.span} resetKey={settings}>
      {props.children}
    </Boundary>
  );
}

/**
 * A live value inside a capsule that hugs its content (`WidgetCard fit`): the slot keeps the width of `widest`, so
 * 9 % -> 12 % -> 100 % never resizes the capsule, the dock pill and its glass canvas (each resize re-captured the backdrop).
 */
export function StableValue(props: { widest: ReactNode; children: ReactNode; className?: string; style?: CSSProperties }) {
  return (
    <span className={`lb-stable inline-grid text-end ${props.className ?? ""}`} style={props.style}>
      <span aria-hidden className="invisible [grid-area:1/1]">{props.widest}</span>
      <span className="truncate [grid-area:1/1]">{props.children}</span>
    </span>
  );
}

export function ProgressBar(props: { value: number; color?: string; height?: number; className?: string }) {
  const { value, color = "var(--lb-accent)", height = 4, className = "" } = props;
  return (
    <div className={`w-full overflow-hidden rounded-full ${className}`} style={{ height, background: "var(--lb-track)" }}>
      <div
        className="h-full rounded-full"
        style={{ width: `${clamp(value, 0, 100)}%`, background: color, transition: "width 600ms cubic-bezier(0.2, 0.8, 0.2, 1)" }}
      />
    </div>
  );
}

export function usageColor(percent: number, base = "var(--lb-green)"): string {
  if (percent >= 90) return "var(--lb-red)";
  if (percent >= 70) return "var(--lb-amber)";
  return base;
}

export function Sparkline(props: { values: number[]; width: number; height: number; color?: string; fill?: boolean; max?: number }) {
  const { values, width, height, color = "var(--lb-accent)", fill = true, max } = props;
  if (values.length < 2) return <svg width={width} height={height} aria-hidden />;
  const hi = max ?? Math.max(...values, 1e-9);
  const lo = max !== undefined ? 0 : Math.min(...values, 0);
  const span = hi - lo || 1;
  const step = width / (values.length - 1);
  const pts = values.map((v, i) => [i * step, height - 1 - ((v - lo) / span) * (height - 2)] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const area = `${line} L${width},${height} L0,${height} Z`;
  const gid = `spark-${Math.abs(values.length * 31 + Math.round(hi * 7))}-${width}`;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden style={{ overflow: "visible" }}>
      {fill && (
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.35} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
      )}
      {fill && <path d={area} fill={`url(#${gid})`} />}
      <path d={line} fill="none" stroke={color} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export function Ring(props: { value: number; size: number; stroke?: number; color?: string; children?: ReactNode }) {
  const { value, size, stroke = 4, color = "var(--lb-accent)", children } = props;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = clamp(value, 0, 100) / 100;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--lb-track)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${c * v} ${c}`}
          style={{ transition: "stroke-dasharray 700ms cubic-bezier(0.2, 0.8, 0.2, 1)" }}
        />
      </svg>
      {children && <div className="absolute inset-0 flex items-center justify-center">{children}</div>}
    </div>
  );
}

/** Open Settings on `tab`. The window is created on demand, so the tab travels in its URL; an
 *  already-open window is told to switch by the backend. */
export function openSettings(tab = "general"): void {
  void ipc.openWindow("settings", tab);
}

const OPEN_MS = 440;
// Keep under the backend's 350 ms SHAPE_LINGER, or the window is cut while the card is still closing.
const CLOSE_MS = 280;

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** The bar (and the tile) wobble when a closing card lands in them. Uses `scale`, so the dock's own
 *  `transform` / `translate` stay untouched. */
function jelly(el: Element | null, strength: number, delay: number): Animation | undefined {
  const at = (x: number, y: number) => ({ scale: `${1 + x * strength} ${1 + y * strength}` });
  return el?.animate([at(0, 0), at(1, -1.6), at(-0.7, 1.2), at(0.4, -0.7), at(-0.2, 0.3), at(0, 0)], { duration: 460, delay, easing: "ease-in-out" });
}

/**
 * Jelly open / close: the card flows out of its tile, stretches, overshoots and settles; closing pushes
 * it back into the bar, which wobbles. Web Animations API, no React render per frame.
 */
function CardFlow(props: { anchor: RefObject<HTMLElement | null>; card: RefObject<HTMLDivElement | null>; closing: boolean; onDone: () => void }) {
  const { anchor, card, closing } = props;
  const onDone = useRef(props.onDone);
  onDone.current = props.onDone;

  useLayoutEffect(() => {
    const cardEl = card.current;
    const a = anchor.current?.getBoundingClientRect();
    const p = cardEl?.getBoundingClientRect();
    if (!cardEl || !a || !p || p.width === 0) {
      onDone.current();
      return;
    }
    const above = p.top + p.height / 2 < a.top + a.height / 2;
    const dir = above ? 1 : -1; // towards the bar
    const x = Math.min(p.width, Math.max(0, a.left + a.width / 2 - p.left));
    const transformOrigin = `${x}px ${above ? "100%" : "0%"}`;
    const frame = (offset: number, sx: number, sy: number, y: number, opacity = 1): Keyframe => ({
      offset,
      opacity,
      transform: `translateY(${y * dir}px) scale(${sx}, ${sy})`,
      transformOrigin,
    });
    const duration = closing ? CLOSE_MS : OPEN_MS;
    const anim = cardEl.animate(
      closing
        ? [frame(0, 1, 1, 0), frame(0.22, 0.97, 1.05, -4), frame(0.7, 0.5, 0.34, 10), frame(1, 0.16, 0.02, 16, 0)]
        : [frame(0, 0.18, 0.04, 16, 0), frame(0.38, 0.92, 1.07, -5), frame(0.58, 1.04, 0.96, 1), frame(0.76, 0.985, 1.018, -1), frame(1, 1, 1, 0)],
      { duration, easing: closing ? "cubic-bezier(0.45, 0, 0.8, 0.6)" : "cubic-bezier(0.25, 0.6, 0.35, 1)", fill: closing ? "forwards" : "backwards" },
    );
    const impact = closing
      ? [jelly(anchor.current?.closest(".lb-pill") ?? null, 0.018, CLOSE_MS - 60), jelly(anchor.current, 0.11, CLOSE_MS - 60)]
      : [];
    let landed = false;
    // A timer, not `finished`: a paused or replaced animation must never leave the card stuck.
    const timer = window.setTimeout(() => {
      landed = true;
      onDone.current();
    }, duration + 20);
    return () => {
      window.clearTimeout(timer);
      anim.cancel();
      // Reopened before the card landed: no wobble. After landing it plays on.
      if (!landed) impact.forEach((i) => i?.cancel());
    };
  }, [anchor, card, closing]);
  return null;
}

/**
 * Popover rendered above (bottom dock) or below (top dock) its anchor, inside the dock window.
 * Opens and closes with a jelly motion (`CardFlow`); reduced motion skips it.
 */
export function Popover(props: {
  suppressNativeContextMenu?: boolean;
  anchor: RefObject<HTMLElement | null>;
  alignToBar?: boolean;
  horizontalMargin?: number;
  centerOffset?: number;
  contentRef?: RefObject<HTMLDivElement | null>;
  allowCompanion?: boolean;
  open: boolean;
  onClose: () => void;
  width: number;
  children: ReactNode;
  /** Custom surface: no default menu background / padding (the caller styles it). */
  surface?: CSSProperties;
  testId?: string;
}) {
  const { anchor, alignToBar, horizontalMargin = 8, centerOffset = 0, contentRef, allowCompanion, open, onClose, width, children, surface, testId } = props;
  const position = useHub((s) => s.position);
  const dockHidden = useHub((s) => s.fullscreen);
  const internalRef = useRef<HTMLDivElement | null>(null);
  const ref = contentRef ?? internalRef;
  const [style, setStyle] = useState<CSSProperties>({ visibility: "hidden" });
  // Stays mounted through the closing flow; `flow` (re)starts the card motion on each open / close.
  const [mounted, setMounted] = useState(open);
  const [flow, setFlow] = useState<"in" | "out" | null>(null);
  const wasOpen = useRef(open);
  // `mounted`: the card is not in the DOM yet on the render where `open` flips, so register once it is.
  useHitRegion(ref, open && mounted, true);

  useLayoutEffect(() => {
    if (open === wasOpen.current) return;
    wasOpen.current = open;
    // Side docks only pop (CSS).
    const motion = !prefersReducedMotion() && (position === "bottom" || position === "top");
    if (open) {
      noteAction(`opened flyout ${anchor.current?.closest<HTMLElement>("[data-widget]")?.dataset.widget ?? testId ?? "popover"}`);
      setMounted(true);
      setFlow(motion ? "in" : null);
    } else if (motion) {
      setFlow("out");
    } else {
      setMounted(false);
    }
  }, [open]);

  useLayoutEffect(() => {
    const el = anchor.current;
    if (!open || !el) return;
    let placed = "";
    const place = () => {
      const placementAnchor = (alignToBar && el.closest(".lb-pill")) || el;
      const r = placementAnchor.getBoundingClientRect();
      const left = clamp(r.left + r.width / 2 - width / 2 + centerOffset, horizontalMargin, window.innerWidth - width - horizontalMargin);
      const side = position === "left" || position === "right" ? position : null;
      const next: CSSProperties = side
        ? { ...placeBeside(r, width, ref.current?.offsetHeight ?? 0, side), width }
        : position === "bottom"
          // Cap to the room left on screen; the card scrolls instead of running off the top / bottom edge.
          ? { left, bottom: window.innerHeight - r.top + 10, width, maxHeight: r.top - 18, overflowY: "auto", overflowX: "hidden" }
          : { left, top: r.bottom + 10, width, maxHeight: window.innerHeight - r.bottom - 18, overflowY: "auto", overflowX: "hidden" };
      // Scrolling inside the card lands here too: re-render only when the card really has to move.
      const key = JSON.stringify(next);
      if (key === placed) return;
      placed = key;
      setStyle(next);
    };
    place();
    // The dock can slide in when a keyboard shortcut opens a flyout while auto-hidden.
    // ResizeObserver does not report transforms, so follow the anchor through that transition.
    let frame = 0;
    const until = performance.now() + 600;
    const follow = () => {
      place();
      if (performance.now() < until) frame = requestAnimationFrame(follow);
    };
    frame = requestAnimationFrame(follow);
    // The tile moves when the dock changes width while the card is open (an app opens, another
    // screen / DPI relayout): follow it. Event-driven, no per-frame measuring.
    const resized = new ResizeObserver(place);
    resized.observe(el.closest(".lb-pill") ?? document.documentElement, { box: "border-box" });
    // Beside a side dock the card is centred on its tile: re-centre when its content grows.
    if (ref.current) resized.observe(ref.current, { box: "border-box" });
    window.addEventListener("resize", place);
    // A full dock scrolls its strip under the wheel: scroll events do not bubble, so capture them.
    window.addEventListener("scroll", place, true);
    return () => {
      cancelAnimationFrame(frame);
      resized.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, anchor, alignToBar, width, horizontalMargin, centerOffset, ref, position, mounted, dockHidden]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (allowCompanion && (target as Element).closest?.("[data-start-system-panel]")) return;
      // A context menu opened from inside the popover (portaled to <body>) belongs to it.
      if (ref.current?.contains(target) || anchor.current?.contains(target) || (target as Element).closest?.('[role="menu"]')) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const onBlur = () => onClose();
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey);
    window.addEventListener("blur", onBlur);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("blur", onBlur);
    };
  }, [open, onClose, anchor, allowCompanion]);

  const positioned = style.visibility !== "hidden";
  if (!mounted || (!open && !positioned)) return null;
  const closing = !open;
  return createPortal(
    <>
      <div
        ref={ref}
        // A closing card is already gone for queries and the pointer; only its picture remains.
        data-testid={closing ? undefined : testId}
        // Always set: dropping it after the flow would restart the CSS pop-in and flash the card.
        data-liquid=""
        className={surface ? "lb-pop fixed z-50" : "lb-menu lb-pop fixed z-50 p-3"}
        style={{
          ...surface,
          ...style,
          transformOrigin: { bottom: "bottom center", top: "top center", left: "center left", right: "center right" }[position],
          color: "var(--lb-text)",
          pointerEvents: closing ? "none" : undefined,
        }}
        onPointerDown={(e) => e.stopPropagation()}
        // Portaled, but React still bubbles to the dock: the wheel must scroll the popover, not the dock.
        onWheel={(e) => e.stopPropagation()}
        onContextMenu={(e) => {
          if (props.suppressNativeContextMenu && !(e.target as Element).closest("input, textarea, [contenteditable=true]")) e.preventDefault();
          e.stopPropagation();
        }}
      >
        {children}
      </div>
      {positioned && flow && (
        <CardFlow
          key={flow}
          anchor={anchor}
          card={ref}
          closing={flow === "out"}
          onDone={() => (flow === "out" ? setMounted(false) : setFlow(null))}
        />
      )}
    </>,
    document.body,
  );
}

