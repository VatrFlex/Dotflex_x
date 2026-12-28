// « Afficher les icônes cachées »: one rounded glass tile with a chevron (^ docked at the bottom, v at
// the top), directly left of the clock tile. The chevron opens a dark frosted card floating 10px above it
// with every notification-area app, dotflex included, in a 5-column grid of crisp icons (name tooltip on
// hover). Icons the user keeps on the bar (right click, `trayPinned`) sit next to the chevron instead, live:
// UniKey's V / E, a mute state.
//
// Left click opens / restores the app; on the bar it is the icon's own click, as on the Windows taskbar.
// Right click opens dotflex's own glass menu (app icon + name, Ouvrir · Menu de l'application · Garder sur la
// barre · Paramètres · Quitter). Everything acts on the application itself (win32/tray_icons.rs):
// the Windows taskbar, its tray and its overflow flyout are never shown or clicked. dotflex's own
// entry opens dotflex's Settings modal or runs the restore-taskbar-and-quit path.

import { AppWindow, ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from "lucide-react";
import { createPortal } from "react-dom";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent } from "react";
import { Popover } from "../components/ui";
import { ContextMenu } from "../components/ContextMenu";
import { UsbDriveRows, useUsbDrives } from "./UsbEjectWidget";
import { getHub, useHub } from "../engine/DataHub";
import { useI18n } from "../i18n";
import { exeKey } from "../lib/dockApps";
import { errorMessage, ipc, subscribe } from "../lib/ipc";
import { usePreview, useSettings } from "../lib/hooks";
import type { TrayAction, TrayIcon, WidgetProps } from "../types/dotflex";

const SAMPLE: TrayIcon[] = [
  { id: "s0", name: "Dotflex", exe: "", iconPng: null, isHiddenOverflow: true, isSelf: true, hasMenu: false },
  { id: "s1", name: "Riot Client", exe: "", iconPng: null, isHiddenOverflow: true, isSelf: false, hasMenu: false },
  { id: "s2", name: "Discord", exe: "", iconPng: null, isHiddenOverflow: true, isSelf: false, hasMenu: false },
  { id: "s3", name: "AMD Software", exe: "", iconPng: null, isHiddenOverflow: true, isSelf: false, hasMenu: false },
];

/** Compact icon grid, expanding vertically as more apps appear. */
const COLUMNS = 5;
const ICON = 16;
const CELL = 26;
const GAP = 2;
const PAD = 8;
const CARD_WIDTH = 184;
/** While the card is open the list is refreshed this often. */
const REFRESH_MS = 3000;

const CARD_SURFACE: CSSProperties = {
  borderRadius: 12,
  // The theme's popover finish (clear glossy sheen on the liquid-glass themes).
  background: "var(--lb-menu)",
  backdropFilter: "blur(30px) saturate(160%)",
  WebkitBackdropFilter: "blur(30px) saturate(160%)",
  border: "var(--lb-border)",
  boxShadow: "0 18px 50px rgba(0, 0, 0, 0.45), 0 2px 8px rgba(0, 0, 0, 0.25), inset 0 1px 0 rgb(255 255 255 / 0.14)",
  padding: PAD,
};

/** Last list, so reopening the card is instant. */
let lastIcons: TrayIcon[] = [];

function TrayGlyph({ icon, size }: { icon: TrayIcon; size: number }) {
  return icon.iconPng ? (
    <img src={icon.iconPng} alt="" draggable={false} style={{ width: size, height: size }} />
  ) : (
    <AppWindow size={size - 2} color="rgba(255, 255, 255, 0.72)" />
  );
}

export function HiddenTrayButton({ preview: previewProp }: WidgetProps) {
  const { t } = useI18n();
  const preview = usePreview() || Boolean(previewProp);
  const position = useHub((s) => s.position);
  const anchor = useRef<HTMLButtonElement | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [appMenu, setAppMenu] = useState<{ icon: TrayIcon; x: number; y: number } | null>(null);
  const [icons, setIcons] = useState<TrayIcon[]>(lastIcons);
  const [loaded, setLoaded] = useState(lastIcons.length > 0);
  const [error, setError] = useState<string | null>(null);
  // Viewport coordinates: the name lives in a portal above the card, so the card never clips it (a single row
  // of icons left no room below a top-row icon) and never scrolls sideways under a long one.
  const [tip, setTip] = useState<{ name: string; x: number; y: number; below: boolean } | null>(null);
  const tipRef = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const el = tipRef.current;
    if (!el || !tip) return;
    const max = Math.max(8, window.innerWidth - el.offsetWidth - 8);
    el.style.left = `${Math.min(max, Math.max(8, tip.x - el.offsetWidth / 2))}px`;
  }, [tip]);
  const pinnedKeys = useSettings()?.trayPinned ?? [];
  const isPinned = (icon: TrayIcon) => pinnedKeys.includes(exeKey(icon.exe));

  const load = useCallback(() => {
    if (getHub().fullscreen) return Promise.resolve();
    return ipc
      .getTrayIcons()
      .then((list) => {
        lastIcons = list;
        setIcons(list);
        setLoaded(true);
      })
      .catch((e) => setError(errorMessage(e)));
  }, []);

  // Warm once so the first open is instant, then refresh only while the card is open.
  useEffect(() => {
    if (preview) return;
    void load();
  }, [preview, load]);
  useEffect(() => {
    if (preview || !open) return;
    void load();
    const timer = window.setInterval(() => void load(), REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [preview, open, load]);

  // Live icons (UniKey's V / E): the new picture is drawn at once. An app that came or went re-lists.
  const iconsRef = useRef(icons);
  iconsRef.current = icons;
  useEffect(() => {
    if (preview) return;
    let timer = 0;
    const off = subscribe("tray:icon", ({ exe, iconPng, gone }) => {
      const known = iconsRef.current.some((i) => i.exe.toLowerCase() === exe);
      if (known && !gone) {
        lastIcons = iconsRef.current.map((i) => (i.exe.toLowerCase() === exe ? { ...i, iconPng: iconPng ?? i.iconPng, hasMenu: true } : i));
        iconsRef.current = lastIcons;
        setIcons(lastIcons);
      } else {
        // Grouped: every app answers at once when Dotflex starts. The delay also lets a quitting app end.
        window.clearTimeout(timer);
        timer = window.setTimeout(() => void load(), 2500);
      }
    });
    return () => {
      window.clearTimeout(timer);
      off();
    };
  }, [preview, load]);

  const closeCard = useCallback(() => {
    setOpen(false);
    setTip(null);
  }, []);
  // Quitting an app shifts focus as its windows close, which would blur the dock and fold the card:
  // keep it open for a moment so the user can quit several apps in a row.
  const holdOpenUntil = useRef(0);
  // USB drives live in this card too: listed under the icons while something is plugged in.
  const usb = useUsbDrives(preview);
  const closeCardUnlessQuitting = useCallback(() => Date.now() > holdOpenUntil.current && closeCard(), [closeCard]);

  const run = (icon: TrayIcon, action: TrayAction) => {
    if (preview) return;
    setError(null);
    // Held until the quit is done (it can wait QUIT_GRACE = 3 s for the windows), then a little longer.
    if (action === "quit") holdOpenUntil.current = Number.POSITIVE_INFINITY;
    if (icon.isSelf) {
      if (action === "quit") void ipc.restoreTaskbarAndQuit();
      else void ipc.openWindow("settings").catch((e) => setError(errorMessage(e)));
      return;
    }
    ipc
      .trayIconAction(icon.id, action)
      .then((outcome) => {
        if (outcome === "stillOpen") setError(t("tray.stillOpen", { name: icon.name }));
      })
      .catch((e) => setError(`${icon.name} : ${errorMessage(e)}`))
      .finally(() => {
        if (action === "quit") {
          holdOpenUntil.current = Date.now() + 1500;
          void load();
        }
      });
  };

  const openAppMenu = (e: ReactMouseEvent<HTMLButtonElement>, icon: TrayIcon) => {
    e.preventDefault();
    e.stopPropagation();
    setTip(null);
    if (preview) return;
    const fallback = () => setAppMenu({ icon, x: e.clientX, y: e.clientY });
    if (icon.hasMenu && !icon.isSelf) {
      holdOpenUntil.current = Number.POSITIVE_INFINITY;
      void ipc.trayIconAction(icon.id, "menu").catch(fallback).finally(() => {
        holdOpenUntil.current = Date.now() + 1000;
      });
    } else {
      fallback();
    }
  };

  const list = preview ? SAMPLE : icons.filter((i) => !isPinned(i));
  const onBar = preview ? [] : pinnedKeys.flatMap((key) => icons.find((i) => exeKey(i.exe) === key) ?? []);
  // A side dock stacks them in fixed-height rows (a share of the square tile would leave the chevron no height).
  const stacked = position === "left" || position === "right";
  const row = stacked ? CELL : undefined;
  // Points where the hidden icons open: toward the screen centre.
  const Chevron = { bottom: ChevronUp, top: ChevronDown, left: ChevronRight, right: ChevronLeft }[position];
  const label = t("tray.showHidden");

  return (
    <div className={`flex shrink-0 items-center ${stacked ? "w-full flex-col" : "h-full"}`} style={{ gap: 4 }}>
      {onBar.map((icon) => (
        <button
          key={icon.id}
          data-testid="tray-pinned"
          className="lb-card lb-focus flex h-full shrink-0 items-center justify-center border-none p-0"
          style={{ width: "calc(var(--lb-icon) + 2px)", height: row }}
          title={icon.name}
          aria-label={icon.name}
          onClick={(e) => {
            e.stopPropagation();
            // The icon's own clicks: the second press of a double click is sent as such.
            run(icon, e.detail % 2 === 0 && e.detail > 0 ? "doubleClick" : "click");
          }}
          onContextMenu={(e) => openAppMenu(e, icon)}
        >
          <TrayGlyph icon={icon} size={ICON} />
        </button>
      ))}
      <button
        ref={anchor}
        data-testid="tray-chevron"
        className="lb-card lb-tray-chevron lb-focus relative flex h-full shrink-0 items-center justify-center border-none"
        style={{ width: "calc(var(--lb-icon) + 10px)", height: row, ["--lb-chevron-nudge" as string]: position === "bottom" ? "-1px" : "1px" }}
        title={error ?? label}
        aria-label={label}
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          if (preview) return;
          setOpen((v) => !v);
        }}
      >
        <Chevron size={17} strokeWidth={2.2} className="lb-muted" />
        {error && <span className="absolute end-[5px] top-[6px] h-1.5 w-1.5 rounded-full" style={{ background: "var(--lb-amber)" }} aria-hidden />}
      </button>
      <Popover suppressNativeContextMenu anchor={anchor} open={open} onClose={closeCardUnlessQuitting} width={CARD_WIDTH} surface={CARD_SURFACE} testId="tray-card">
        <span className="dfx-shine" aria-hidden />
        <div data-testid="tray-panel" className="relative">
          {list.length > 0 ? (
            <div
              ref={gridRef}
              data-testid="tray-grid"
              className="grid justify-items-center"
              style={{ gridTemplateColumns: `repeat(${COLUMNS}, 1fr)`, gap: GAP }}
            >
              {list.map((icon) => (
                <button
                  key={icon.id}
                  data-testid="tray-icon"
                  data-self={icon.isSelf ? "" : undefined}
                  className="lb-tray-cell lb-focus flex items-center justify-center border-none bg-transparent p-0"
                  style={{ width: CELL, height: CELL }}
                  aria-label={icon.name}
                  onPointerEnter={(e) => {
                    const r = e.currentTarget.getBoundingClientRect();
                    // Above the icon, unless the window's top edge is too close (36 px = the name + its 9 px gap).
                    const below = r.top < 36;
                    setTip({ name: icon.name, x: r.left + r.width / 2, y: below ? r.bottom : r.top, below });
                  }}
                  onPointerLeave={() => setTip(null)}
                  onClick={(e) => {
                    e.stopPropagation();
                    closeCard();
                    run(icon, "open");
                  }}
                  // The card stays open under the menu: quitting several apps in a row.
                  onContextMenu={(e) => openAppMenu(e, icon)}
                >
                  <TrayGlyph icon={icon} size={ICON} />
                </button>
              ))}
            </div>
          ) : (
            <div className="py-1 text-center" style={{ fontSize: "var(--lb-small)", color: "rgba(255, 255, 255, 0.6)" }}>
              {loaded ? t("tray.none") : t("tray.loading")}
            </div>
          )}
          {tip &&
            createPortal(
              <div ref={tipRef} data-testid="tray-tooltip" className="lb-tray-tip" data-below={tip.below ? "" : undefined} style={{ top: tip.y }}>
                {tip.name}
              </div>,
              document.body,
            )}
        </div>
        {usb.drives && usb.drives.length > 0 && (
          <div data-testid="tray-usb" className="mt-3">
            <div className="mb-1.5 text-[11px] font-semibold" style={{ color: "rgba(255, 255, 255, 0.6)" }}>{t("widget.usb.name")}</div>
            {usb.error && <div className="mb-1.5 text-[11.5px]" style={{ color: "var(--lb-red)" }}>{usb.error}</div>}
            <UsbDriveRows drives={usb.drives} busy={usb.busy} onEject={usb.eject} compact />
          </div>
        )}
      </Popover>
      {appMenu && <ContextMenu x={appMenu.x} y={appMenu.y} preferUp={position === "bottom"} onClose={() => setAppMenu(null)} items={[
        { id: "open", label: t("tray.open"), onSelect: () => run(appMenu.icon, "open") },
        { id: "quit", label: t("tray.quit"), danger: true, onSelect: () => run(appMenu.icon, "quit") },
      ]} />}
    </div>
  );
}
