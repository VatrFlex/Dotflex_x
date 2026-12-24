// Sound wave hanging from the bar's inner edge (Dynamic Island style). Driven by the overall
// playback peak only: it follows loudness, it is not a frequency spectrum.
import { useEffect, useRef, useState, type RefObject } from "react";
import { useHitRegion } from "../lib/hitRegions";
import { envelope, subscribePulse } from "../lib/pulse";

const H = 16;

/** `w` is the real width in px: crests stay the same size on a short and on a full-width bar. */
function wave(w: number, level: number, time: number, cursor: number, press: number): string {
  const steps = Math.ceil(w / 2);
  let d = "M0,0";
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const x = u * w;
    const taper = Math.min(1, x / 28, (w - x) / 28);
    // A slow second wave makes neighbouring crests differ in height.
    const vary = 0.7 + 0.3 * Math.sin(x / 16 - time / 210);
    const y = level * taper * (3 + 11 * vary * (0.5 + 0.5 * Math.sin(x / 2.6 - time / 90)));
    // Squashed around the cursor, smoothly back to full height further away.
    const dent = 1 - 0.85 * press * Math.exp(-(((x - cursor) / 48) ** 2));
    d += `L${x.toFixed(1)},${(y * dent).toFixed(2)}`;
  }
  return `${d}L${w},0`;
}

export function SoundWave({ up, eco, color }: { up: boolean; eco: boolean; color?: string }) {
  const svg = useRef<SVGSVGElement>(null);
  const path = useRef<SVGPathElement>(null);
  // The dock window is click-through outside registered regions: claim the strip only while the wave shows.
  const [visible, setVisible] = useState(false);
  useHitRegion(svg as unknown as RefObject<HTMLElement | null>, visible);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let peak = 0, level = 0, frame = 0, last = 0;
    let cursor = 0, over = false, press = 0;
    const move = (e: PointerEvent) => {
      const r = svg.current?.getBoundingClientRect();
      over = !!r && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top - 4 && e.clientY <= r.bottom + 4;
      if (over && r) cursor = e.clientX - r.left;
    };
    const leave = () => (over = false);
    window.addEventListener("pointermove", move);
    document.documentElement.addEventListener("pointerleave", leave);
    const draw = (time: number) => {
      if (!eco || time - last >= 32) {
        last = time;
        level = envelope(level, peak);
        press += ((over ? 1 : 0) - press) * 0.22;
        if (svg.current) svg.current.style.opacity = String(Math.min(1, level * 6));
        const w = svg.current?.clientWidth ?? 0;
        svg.current?.setAttribute("viewBox", `0 0 ${w} ${H}`);
        path.current?.setAttribute("d", wave(w, level, time, cursor, press));
        setVisible(level > 0);
        if (!level && !peak) {
          frame = 0;
          return;
        }
      }
      frame = requestAnimationFrame(draw);
    };
    const off = subscribePulse((p) => {
      peak = p.peak;
      if (peak > 0 && !frame) frame = requestAnimationFrame(draw);
    }, eco);
    return () => {
      off();
      window.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", leave);
      cancelAnimationFrame(frame);
    };
  }, [eco]);

  return (
    <svg
      ref={svg}
      aria-hidden
      preserveAspectRatio="none"
      className="pointer-events-auto absolute left-1/2 overflow-visible"
      style={{
        width: "calc(100% - var(--lb-radius))",
        height: H,
        opacity: 0,
        [up ? "bottom" : "top"]: "calc(100% - 1px)",
        transform: `translateX(-50%)${up ? " scaleY(-1)" : ""}`,
      }}
    >
      <path ref={path} style={{ fill: color || "var(--lb-surface)", stroke: color || "color-mix(in oklab, var(--lb-text) 45%, transparent)" }} strokeWidth={1.3} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
