// « Cadre image »: an AIO-screen-style tile showing the user's GIF / WebP / PNG / JPG (or a looping
// preset) in a concentric glass frame. Files are copied by the backend into
// %APPDATA%\dotflex\widget_media and served as wgmedia://; SQLite keeps only the settings (notes
// table, key `media-frame:<instance>`). The image is unmounted while the dock is hidden, so a GIF
// costs no decoding and no memory behind a fullscreen app.

import { convertFileSrc } from "@tauri-apps/api/core";
import { ImagePlus, Trash2, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Popover } from "../components/ui";
import { useHub } from "../engine/DataHub";
import { useI18n } from "../i18n";
import { errorMessage, ipc } from "../lib/ipc";
import type { WidgetProps } from "../types/dotflex";

type FrameConfig = { source: { kind: "file"; name: string } | null; fit: "cover" | "contain"; ratio?: number };
const DEFAULT: FrameConfig = { source: null, fit: "cover" };
export const EXTENSIONS: Record<string, string> = { "image/gif": "gif", "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
const noteKey = (id: string) => `media-frame:${id}`;

function parse(raw: string): FrameConfig {
  try {
    const v = JSON.parse(raw);
    return { source: v.source?.kind === "file" && typeof v.source.name === "string" ? v.source : null,
      fit: v.fit === "contain" ? "contain" : "cover",
      ratio: typeof v.ratio === "number" && v.ratio >= 1 && v.ratio <= 12 ? v.ratio : undefined };
  } catch { return DEFAULT; }
}

/** GIF / WebP may be animated: every frame is decoded and kept while the image is on screen. */
export const mayAnimate = (url: string) => /\.(gif|webp)(?:$|[?#])/i.test(url);

/**
 * First frame of `url` painted once into a canvas at the tile's pixel size; the decoded image is dropped
 * right after, so no frame is decoded or cached while it shows. « Mode économie » uses it for animated images.
 */
export function StillFrame({ url, fit, ratio }: { url: string; fit: "cover" | "contain"; ratio: number }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      const canvas = ref.current;
      const ctx = canvas?.getContext("2d");
      if (!canvas || !ctx || !img.naturalWidth || !img.naturalHeight) return;
      const box = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.round(box.width * devicePixelRatio));
      canvas.height = Math.max(1, Math.round(box.height * devicePixelRatio));
      const pick = fit === "cover" ? Math.max : Math.min;
      const scale = pick(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight);
      const w = img.naturalWidth * scale;
      const h = img.naturalHeight * scale;
      ctx.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
      img.src = "";
    };
    img.src = url;
    return () => {
      img.onload = null;
      img.src = "";
    };
  }, [url, fit, ratio]);
  return <canvas ref={ref} aria-hidden className="absolute inset-0 h-full w-full" />;
}


export function MediaFrameWidget({ instance, preview }: WidgetProps) {
  const { t } = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [config, setConfig] = useState<FrameConfig>(DEFAULT);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hidden = useHub((s) => s.fullscreen);
  const eco = useHub((s) => s.settings?.ecoMode === true);
  const [hover, setHover] = useState(false);
  const [dragRatio, setDragRatio] = useState<number | null>(null);
  useEffect(() => {
    if (!preview) void ipc.getNote(noteKey(instance.instanceId)).then((raw) => raw && setConfig(parse(raw))).catch(() => undefined);
  }, [instance.instanceId, preview]);
  const save = (next: FrameConfig) => {
    setConfig(next);
    void ipc.saveNote(noteKey(instance.instanceId), JSON.stringify(next)).catch((e) => setError(errorMessage(e)));
  };
  const upload = async (file: File) => {
    const ext = EXTENSIONS[file.type];
    if (!ext) { setError(t("frame.badType")); return; }
    setBusy(true); setError(null);
    try {
      const name = await ipc.mediaFrameSave(new Uint8Array(await file.arrayBuffer()), ext, config.source?.name ?? null);
      save({ ...config, source: { kind: "file", name } });
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  };
  const remove = () => {
    if (config.source) void ipc.mediaFrameDelete(config.source.name).catch(() => undefined);
    save({ ...config, source: null });
  };
  const ratio = dragRatio ?? config.ratio ?? 1;
  const resize = (e: React.PointerEvent<HTMLDivElement>) => {
    if (preview || e.button !== 0 || !ref.current) return;
    e.preventDefault(); e.stopPropagation();
    const handle = e.currentTarget;
    const rect = ref.current.getBoundingClientRect();
    const vertical = Boolean(ref.current.closest('[data-orient="vertical"]'));
    const reverse = !vertical && getComputedStyle(ref.current).direction === "rtl";
    const thickness = vertical ? rect.width : rect.height;
    const length = vertical ? rect.height : rect.width;
    const origin = vertical ? e.clientY : e.clientX;
    let next = ratio;
    handle.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => {
      const delta = (vertical ? ev.clientY : ev.clientX) - origin;
      next = Math.round(Math.max(1, Math.min(12, (length + delta * (reverse ? -1 : 1)) / thickness)) * 100) / 100;
      setDragRatio(next);
    };
    const finish = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", finish);
      handle.removeEventListener("pointercancel", finish);
      save({ ...config, ratio: next });
      setDragRatio(null);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", finish);
    handle.addEventListener("pointercancel", finish);
  };
  const url = config.source ? convertFileSrc(config.source.name, "wgmedia") : null;
  return <>
    <div ref={ref} role="button" tabIndex={0} aria-label={t("widget.media-frame.name")}
      className="lb-card lb-frame lb-focus relative flex shrink-0 cursor-pointer items-center justify-center overflow-hidden"
      style={{ width: `calc((var(--lb-height) - 2 * var(--lb-padding)) * ${ratio})`, height: "calc(var(--lb-height) - 2 * var(--lb-padding))" }}
      onClick={() => !preview && setOpen((v) => !v)} onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && !preview) { e.preventDefault(); setOpen((v) => !v); } }}
      onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)}>
      {!hidden && (url ? eco && !hover && mayAnimate(url) ? <StillFrame url={url} fit={config.fit} ratio={ratio} /> :
        <img src={url} alt="" draggable={false} className="absolute inset-0 h-full w-full" style={{ objectFit: config.fit }} /> :
        <ImagePlus size={16} className="lb-muted" />)}
      {!preview && <div className="lb-frame-resize" aria-hidden title={t("frame.resize")} onPointerDown={resize} onClick={(e) => e.stopPropagation()} />}
    </div>
    <input ref={fileRef} type="file" accept="image/gif,image/png,image/jpeg,image/webp" className="hidden"
      onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void upload(f); }} />
    <Popover anchor={ref} open={open} onClose={() => setOpen(false)} width={260} testId="frame-flyout">
      <div className="mb-2 font-semibold">{t("widget.media-frame.name")}</div>
      <button className="lb-icon-btn lb-focus mb-2 flex h-8 w-full items-center justify-center gap-1.5 font-semibold"
        style={{ background: "var(--lb-accent)", color: "#fff" }} disabled={busy} onClick={() => fileRef.current?.click()}>
        <Upload size={13} /> {busy ? t("common.loading") : t("frame.choose")}
      </button>
      {error && <div className="mb-2 text-[11px]" style={{ color: "var(--lb-red)" }}>{error}</div>}
      {config.source && <button className="lb-icon-btn lb-focus flex h-7 w-full items-center justify-center gap-1.5 text-[12px]"
        style={{ color: "var(--lb-red)" }} onClick={remove}><Trash2 size={12} /> {t("frame.remove")}</button>}
    </Popover>
  </>;
}
