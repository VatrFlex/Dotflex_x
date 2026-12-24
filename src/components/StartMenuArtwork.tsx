import { convertFileSrc } from "@tauri-apps/api/core";
import { ImagePlus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useI18n } from "../i18n";
import { errorMessage, ipc } from "../lib/ipc";
import { EXTENSIONS } from "../widgets/MediaFrameWidget";

const KEY = "start-menu-artwork";

export function StartMenuArtwork() {
  const { t } = useI18n();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    void ipc.getNote(KEY).then((value) => { if (active) setName(value || ""); }).catch(() => undefined);
    return () => { active = false; };
  }, []);
  const upload = async (file: File) => {
    const ext = EXTENSIONS[file.type];
    if (!ext) return;
    setBusy(true);
    try {
      const saved = await ipc.mediaFrameSave(new Uint8Array(await file.arrayBuffer()), ext, name || null);
      await ipc.saveNote(KEY, saved);
      setName(saved);
    } catch (e) {
      void ipc.pushToast({ id: "start-artwork", kind: "system", title: t("frame.badType"), subtitle: errorMessage(e) }).catch(() => undefined);
    } finally { setBusy(false); }
  };
  const remove = async () => {
    await ipc.saveNote(KEY, "");
    setName("");
    if (name) void ipc.mediaFrameDelete(name).catch(() => undefined);
  };
  const choose = () => {
    // Keep the file input alive if the native dialog closes the Start popover.
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/gif,image/png,image/jpeg,image/webp";
    input.hidden = true;
    document.body.appendChild(input);
    input.addEventListener("change", () => {
      const file = input.files?.[0];
      input.remove();
      if (file) void upload(file);
    }, { once: true });
    input.addEventListener("cancel", () => input.remove(), { once: true });
    input.click();
  };
  return <div className="lb-start-artwork group">
    <button className="lb-start-artwork-image lb-focus" aria-label={t("frame.choose")} title={t("frame.choose")}
      disabled={busy} onClick={choose}>
      {name ? <img src={convertFileSrc(name, "wgmedia")} alt="" draggable={false} /> : <ImagePlus size={20} />}
    </button>
    {name && <button className="lb-start-artwork-remove lb-icon-btn lb-focus pointer-events-none opacity-0 transition-all duration-200 group-hover:pointer-events-auto group-hover:scale-100 group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100" aria-label={t("frame.remove")}
      title={t("frame.remove")} onClick={() => void remove().catch(() => undefined)}><Trash2 size={12} /></button>}
  </div>;
}
