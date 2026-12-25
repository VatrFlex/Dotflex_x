import { useEffect, useRef } from "react";
import { envelope, subscribePulse } from "../lib/pulse";

/** Small spectrum drawn into a glass card; the pulse follows system playback volume. */
export function AudioSpectrumSurface({ maxHeight = 76 }: { maxHeight?: number }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    let level = 0;
    let phase = 0;
    let frame = 0;
    let width = 0;
    let height = 0;
    const dpr = Math.min(2, window.devicePixelRatio || 1);

    const draw = () => {
      frame = 0;
      ctx.clearRect(0, 0, width, height);
      if (width < 2 || height < 2 || level < 0.015) return;
      const band = Math.min(maxHeight, height * 0.72);
      const baseline = height - Math.max(2, band * 0.045);
      const count = Math.max(8, Math.min(72, Math.floor(width / 5)));
      const gap = Math.min(2, width / count * 0.24);
      const barW = Math.max(1, (width - gap * (count - 1)) / count);
      const step = Math.max(2.4, band / 24);
      for (let i = 0; i < count; i++) {
        const x = i * (barW + gap);
        const wave = 0.22 + 0.78 * (0.5 + 0.5 * Math.sin(i * 0.47 + phase)) * (0.62 + 0.38 * Math.sin(i * 0.19 - phase * 0.72));
        const barH = band * level * wave;
        const segments = Math.floor(barH / step);
        for (let j = 0; j < segments; j++) {
          const y = baseline - (j + 1) * step;
          const t = j / Math.max(1, segments - 1);
          ctx.fillStyle = t < 0.58 ? `rgba(30,225,255,${0.22 + level * 0.56})` : t < 0.84 ? `rgba(124,96,255,${0.26 + level * 0.58})` : `rgba(255,74,223,${0.3 + level * 0.62})`;
          ctx.fillRect(x, y, barW, Math.max(1, step - 1));
        }
        ctx.fillStyle = `rgba(39,190,255,${level * 0.09 * wave})`;
        ctx.fillRect(x, baseline + 1, barW, Math.min(8, band * 0.13));
      }
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(draw); };
    const resize = () => {
      // Layout size, not getBoundingClientRect: the menu opens scaled down, and a rect measured then
      // left a tiny backing store stretched into blurry bars until the next resize.
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      const w = Math.max(1, Math.round(width * dpr));
      const h = Math.max(1, Math.round(height * dpr));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // Resizing wipes the canvas: repaint now, before the browser shows it, or the wave blinks.
      if (frame) cancelAnimationFrame(frame);
      draw();
    };
    const off = subscribePulse(({ peak }) => {
      level = envelope(level, peak);
      phase = performance.now() / 360;
      schedule();
    });
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();
    return () => { off(); observer.disconnect(); if (frame) cancelAnimationFrame(frame); };
  }, [maxHeight]);

  return <canvas ref={canvasRef} aria-hidden className="lb-audio-spectrum" />;
}
