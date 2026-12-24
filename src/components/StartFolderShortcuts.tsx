import { useRef, useState, type PointerEvent } from "react";
import { START_FOLDERS } from "../lib/startFolders";
import { patchSettings } from "../lib/hooks";
import { useCapture } from "../lib/hitRegions";
import { ipc } from "../lib/ipc";
import { useI18n } from "../i18n";

export function StartFolderShortcuts({ folders, onClose }: { folders: string[]; onClose: () => void }) {
  const { t } = useI18n();
  const drag = useRef<{ id: string; x: number; pointer: number; order: string[]; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const [draft, setDraft] = useState<string[] | null>(null);
  const [active, setActive] = useState(false);
  useCapture(active);
  const order = [...new Set(draft ?? folders)].filter((id) => START_FOLDERS.some((f) => f.id === id));
  const save = (next: string[]) => {
    setDraft(next);
    void patchSettings((s) => {
      const current = s.startFolders ?? folders;
      return { ...s, startFolders: [...new Set([...next.filter((id) => current.includes(id)), ...current])] };
    }).catch(() => undefined).finally(() => setDraft(null));
  };
  const begin = (e: PointerEvent<HTMLButtonElement>, id: string) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id, x: e.clientX, pointer: e.pointerId, order, moved: false };
    suppressClick.current = false;
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return;
    if (!d.moved && Math.abs(e.clientX - d.x) < 5) return;
    if (!d.moved) {
      d.moved = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      setActive(true);
    }
    const target = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-start-folder]")?.dataset.startFolder;
    if (!target || target === d.id) return;
    const from = d.order.indexOf(d.id), to = d.order.indexOf(target);
    if (from < 0 || to < 0) return;
    const next = [...d.order];
    next.splice(from, 1);
    next.splice(to, 0, d.id);
    d.order = next;
    setDraft(next);
  };
  const finish = (cancel: boolean) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    setActive(false);
    if (!d.moved) return;
    suppressClick.current = true;
    window.setTimeout(() => { suppressClick.current = false; }, 0);
    if (cancel) setDraft(null); else save(d.order);
  };
  return <div className="flex min-w-0 flex-wrap items-center justify-end gap-1"
    onPointerMove={move} onPointerUp={() => finish(false)} onPointerCancel={() => finish(true)}
    onLostPointerCapture={(e) => { if (e.target === e.currentTarget) finish(true); }}>
    {order.map((id) => {
      const folder = START_FOLDERS.find((f) => f.id === id);
      if (!folder) return null;
      const Icon = folder.icon;
      return <button key={id} data-start-folder={id} data-testid={`sysmenu-folder-${id}`}
        className="lb-icon-btn lb-focus lb-start-folder h-7 w-7 shrink-0" title={`${t(folder.label)} · ${t("start.reorder")}`}
        aria-label={t(folder.label)} aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight"
        onPointerDown={(e) => begin(e, id)}
        onKeyDown={(e) => {
          if (!e.altKey || !["ArrowLeft", "ArrowRight"].includes(e.key)) return;
          e.preventDefault();
          const next = [...order], from = next.indexOf(id);
          const to = Math.max(0, Math.min(next.length - 1, from + (e.key === "ArrowLeft" ? -1 : 1)));
          next.splice(from, 1); next.splice(to, 0, id); save(next);
        }}
        onClick={() => {
          if (suppressClick.current) return;
          onClose(); void ipc.openTarget(folder.target).catch(() => undefined);
        }}><Icon size={17} strokeWidth={1.75} /></button>;
    })}
  </div>;
}
