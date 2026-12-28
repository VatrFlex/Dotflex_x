// The Windows button at the far left of the dock, right against the app icons, and its menu laid out
// like the Windows 11 Start menu in glass: app search on top, the Dotflex pins as an « Épinglé » grid,
// option rows with liquid glass switches (network, Bluetooth, Mode Clear, Ambiance Musique, Do not
// disturb) and Windows settings, and the user + power footer (lock, sleep, restart and shut down, the last two behind an
// in-menu confirmation). Closes on an outside click or Escape.

import {
  Plane, Accessibility, Captions,
  SunMoon, BatteryCharging, Image as ImageIcon, 
  ArrowLeft,
  Bluetooth,
  ChevronRight,
  EthernetPort,
  Lock,
  Ellipsis,
  Gamepad2,
  Headphones,
  Keyboard,
  Laptop,
  Mouse,
  Plus,
  RefreshCw,
  ScreenShare,
  Smartphone,
  WifiHigh,
  WifiLow,
  WifiZero,
  MoonStar,
  Power,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  User,
  Wifi,
  WifiOff,
  type LucideIcon, Pin, PinOff,
} from "lucide-react";
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { AppIcon } from "./AppIcon";
import { ContextMenu, type MenuItem } from "./ContextMenu";
import { LiquidGlassToggle } from "./LiquidGlassToggle";
import { PanelBackdrop, type BackdropState } from "./PanelBackdrop";
import { Popover, openSettings } from "./ui";
import { useI18n } from "../i18n";
import { patchSettings, useSettings } from "../lib/hooks";
import { acquireWinKey, canElevate, errorMessage, ipc, isExtraDock, subscribe } from "../lib/ipc";
import { uninstallItem } from "../lib/uninstall";
import { useRadios } from "../widgets/SystemWidgets";
import { StillFrame, mayAnimate } from "../widgets/MediaFrameWidget";
import { setHub, useHub } from "../engine/DataHub";
import { clamp } from "../lib/format";
import { THEMES } from "../engine/ThemeEngine";
import { DEFAULT_START_FOLDERS } from "../lib/startFolders";
import { StartMenuArtwork } from "./StartMenuArtwork";
import { StartFolderShortcuts } from "./StartFolderShortcuts";
import { StartMenuResizeHandles } from "./StartMenuResizeHandles";
import { StartSoundGlyph } from "./StartSoundGlyph";
import { AudioSpectrumSurface } from "./AudioSpectrumSurface";
import { StartSystemPanels } from "./StartSystemPanels";
import { startMenuDimensions } from "../lib/startMenuLayout";
import type { AppHit, BtDevice, WifiNetwork } from "../types/dotflex";

/** Icons share one stroke weight across the button and the menu. */
const STROKE = 1.75;
/** Start-menu surface: radius 24, padding 14 -> inner tiles and rows use 24 - 14 = 10. */
const RADIUS = 24;
const PAD = 14;
const INNER = RADIUS - PAD;
/** Width of the Start-style menu (the native-options list keeps the same card). */

const SURFACE: CSSProperties = {
  borderRadius: RADIUS,
  padding: PAD,
  background: "var(--lb-menu)",
  border: "1px solid rgb(255 255 255 / 0.14)",
  boxShadow: "inset 0 1px 0 rgb(255 255 255 / 0.16), inset 0 0 0 1px rgb(255 255 255 / 0.03), var(--lb-shadow)",
  backdropFilter: "blur(30px) saturate(170%)",
  WebkitBackdropFilter: "blur(30px) saturate(170%)",
};

type PowerKind = "lock" | "sleep" | "restart" | "shutdown";

/** Dotflex "Liquid-Glass Capsule" mark (same design as the app icon, public/favicon.svg): one floating
 *  horizontal glass pill with a bright top rim, a soft inner highlight and a faint warm prism along its lower
 *  edge. Follows the text color, so it turns graphite on the light theme. */
export function BrandGlyph() {
  return (
    <svg viewBox="0 0 24 12" aria-hidden style={{ width: "70%", height: "auto", overflow: "visible" }}>
      <defs>
        <linearGradient id="lb-cap-body" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" style={{ stopColor: "var(--lb-text)", stopOpacity: 0.24 }} />
          <stop offset="100%" style={{ stopColor: "var(--lb-text)", stopOpacity: 0.07 }} />
        </linearGradient>
        <linearGradient id="lb-cap-rim" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" style={{ stopColor: "var(--lb-text)", stopOpacity: 0.95 }} />
          <stop offset="55%" style={{ stopColor: "var(--lb-text)", stopOpacity: 0.32 }} />
          <stop offset="100%" style={{ stopColor: "var(--lb-text)", stopOpacity: 0.6 }} />
        </linearGradient>
        <linearGradient id="lb-cap-prism" x1="0" y1="0" x2="1" y2="0">
          <stop offset="15%" stopColor="#ffb86b" stopOpacity="0" />
          <stop offset="50%" stopColor="#ffd9a0" stopOpacity="0.85" />
          <stop offset="85%" stopColor="#9fdcff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect x="0.6" y="0.6" width="22.8" height="10.8" rx="5.4" fill="url(#lb-cap-body)" stroke="url(#lb-cap-rim)" strokeWidth="1.1" />
      <rect x="3" y="2.3" width="18" height="3.6" rx="1.8" fill="#fff" fillOpacity="0.26" />
      <path d="M6.5 11.15H17.5" stroke="url(#lb-cap-prism)" strokeWidth="0.9" strokeLinecap="round" />
    </svg>
  );
}

/** Buttons modelled on Windows quick settings. */
const EXTRA_TILES: { id: string; ru: string; en: string; icon: LucideIcon }[] = [
  { id: "airplane", ru: "Режим «в самолёте»", en: "Airplane mode", icon: Plane },
  { id: "accessibility", ru: "Специальные возможности", en: "Accessibility", icon: Accessibility },
  { id: "power", ru: "Питание", en: "Power", icon: BatteryCharging },
  { id: "captions", ru: "Автоматические субтитры", en: "Live captions", icon: Captions },
  { id: "nightlight", ru: "Ночной свет", en: "Night light", icon: SunMoon },
];
const ALL_TILES = [
  { id: "network", ru: "Интернет", en: "Network" },
  { id: "bluetooth", ru: "Bluetooth", en: "Bluetooth" },
  { id: "capture", ru: "Видно при записи", en: "Visible in capture" },
  { id: "winsettings", ru: "Параметры Windows", en: "Windows settings" },
  ...EXTRA_TILES,
];
const TILES_KEY = "dotflex.startTiles";
function loadTiles(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(TILES_KEY) ?? "null");
    if (Array.isArray(saved)) return saved.filter((x): x is string => typeof x === "string");
  } catch { /* first run or unreadable */ }
  return ["network", "bluetooth", "capture", "winsettings"];
}

/** One app in the « Épinglé » grid / search results: icon over a two-line-max name, like Start. */
function AppCell({ name, iconKey, onClick, onContextMenu, active, testId }: { name: string; iconKey: string; onClick: (e: React.MouseEvent) => void; onContextMenu: (e: React.MouseEvent) => void; active?: boolean; testId: string }) {
  return (
    <button
      data-testid={testId}
      data-active={active || undefined}
      title={name}
      className={`lb-row lb-focus flex min-w-0 flex-col items-center gap-1.5 border-none bg-transparent px-1 pb-1.5 pt-2.5${testId === "sysmenu-hit" ? " lb-hit" : ""}`}
      style={{ borderRadius: INNER, color: "var(--lb-text)" }}
      onClick={onClick}
      onContextMenu={onContextMenu}
    >
      <AppIcon iconKey={iconKey} size={34} />
      <span className="line-clamp-2 w-full text-center text-[11px] leading-tight">{name}</span>
    </button>
  );
}

/** One option at the bottom of the Start menu: icon, name and the liquid glass switch (or a chevron for
 *  links such as Ethernet / Windows settings). The whole row toggles; the switch mirrors it. */
function OptionRow(props: { icon: LucideIcon; label: string; title: string; checked?: boolean | null; busy?: boolean; onClick: () => void; testId: string; onMore?: () => void; moreLabel?: string }) {
  const { icon: Icon, label, title, checked, busy, onClick, testId, onMore, moreLabel } = props;
  const isSwitch = checked !== undefined;
  return (
    <div
      title={title}
      data-start-option=""
      data-active={checked === true ? "" : undefined}
      className="lb-row flex min-w-0 items-center"
      style={{ borderRadius: 12, opacity: busy ? 0.65 : 1 }}
    >
      <button
        data-testid={testId}
        className="lb-focus flex min-h-10 min-w-0 flex-1 items-center gap-2.5 border-none bg-transparent py-1.5 ps-2.5 pe-2 text-start"
        style={{ borderRadius: 12, color: "var(--lb-text)" }}
        role={isSwitch ? "switch" : undefined}
        aria-checked={isSwitch ? checked === true : undefined}
        disabled={busy || checked === null}
        onClick={onClick}
      >
        <span className="lb-start-option-icon flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px]">
          <Icon size={15} strokeWidth={STROKE} className="shrink-0" style={{ color: checked === true ? "var(--lb-accent)" : "var(--lb-muted)" }} />
        </span>
        <span className="min-w-0 flex-1 truncate text-[12px] font-semibold">{label}</span>
        {isSwitch ? (
          <span aria-hidden className="start-option-switch" data-on={checked === true}><span /></span>
        ) : <ChevronRight className="rtl-flip shrink-0" size={15} strokeWidth={STROKE} />}
      </button>
      {onMore && (
        <button data-testid={`${testId}-more`} className="lb-icon-btn lb-focus me-2 h-6 w-6 shrink-0" style={{ borderRadius: INNER - 4 }} aria-label={moreLabel} title={moreLabel} onClick={onMore}>
          <Ellipsis size={15} strokeWidth={STROKE} />
        </button>
      )}
    </div>
  );
}

/** Footer icon button (Dotflex settings, native options, power). */
function FooterButton({ icon: Icon, label, onClick, testId, expanded, compact }: { icon: LucideIcon; label: string; onClick: () => void; testId: string; expanded?: boolean; compact?: boolean }) {
  return (
    <button data-testid={testId} title={label} aria-label={label} aria-expanded={expanded} className={`lb-icon-btn lb-focus shrink-0 ${compact ? "h-7 w-7" : "h-9 w-9"}`} style={{ borderRadius: INNER }} onClick={onClick}>
      <Icon size={17} strokeWidth={STROKE} />
    </button>
  );
}

// shortcut: labels are the requested French strings, not i18n keys; move them to translations.ts if the menu must follow the UI language.
const WINX = [
  "apps", "power-options", "eventvwr", "system", "devmgmt", "network", "diskmgmt", "compmgmt", "terminal", "terminal-admin",
  null,
  "taskmgr", "settings", "explorer", "search", "run",
  null,
] as const;

function WinxRow({ label, onClick, testId, chevron, expanded }: { label: string; onClick: () => void; testId: string; chevron?: boolean; expanded?: boolean }) {
  return (
    <button
      data-testid={testId}
      aria-expanded={expanded}
      className="lb-row lb-focus flex w-full items-center gap-2.5 border-none bg-transparent px-2 py-[5px] text-start"
      style={{ borderRadius: INNER }}
      onClick={onClick}
    >
      <span className="min-w-0 flex-1 truncate text-[12px] font-medium">{label}</span>
      {chevron && <ChevronRight size={14} strokeWidth={STROKE} className="rtl-flip shrink-0 lb-faint" style={{ transform: expanded ? "rotate(90deg)" : undefined, transition: "transform 160ms ease" }} />}
    </button>
  );
}

const Separator = () => <div className="mx-1.5 my-1 h-px" style={{ background: "var(--lb-track)" }} />;

/** The radio switch a sub-view shows in its header when it stands alone (Quick Toggles flyout). */
export interface RadioSwitch {
  on: boolean | null;
  busy: boolean;
  onToggle: () => void;
}

/** Header of a sub-view: back arrow + title (title alone without `onBack`), optional action and radio switch. */
function SubHeader({ title, onBack, action, radio }: { title: string; onBack?: () => void; action?: { label: string; icon: LucideIcon; onClick: () => void; spinning?: boolean }; radio?: RadioSwitch }) {
  const Action = action?.icon;
  return (
    <div className="flex items-center gap-1">
      {onBack ? (
        <button data-testid="sub-back" className="lb-row lb-focus flex min-w-0 flex-1 items-center gap-2 border-none bg-transparent px-2 py-1.5 text-start" style={{ borderRadius: INNER }} onClick={onBack} autoFocus>
          <ArrowLeft size={15} strokeWidth={STROKE} className="rtl-flip shrink-0 lb-muted" />
          <span className="truncate text-[12px] font-semibold">{title}</span>
        </button>
      ) : (
        <span className="min-w-0 flex-1 truncate px-2 py-1.5 text-[13px] font-semibold">{title}</span>
      )}
      {action && Action && (
        <button className="lb-icon-btn lb-focus h-7 w-7 shrink-0" style={{ borderRadius: INNER - 3 }} aria-label={action.label} title={action.label} onClick={action.onClick}>
          <Action size={14} strokeWidth={STROKE} className={action.spinning ? "animate-spin" : undefined} />
        </button>
      )}
      {radio && (
        <span className="ms-1 me-1 flex shrink-0">
          <LiquidGlassToggle size={20} variant="gel" label={title} onText="" offText="" checked={radio.on === true} disabled={radio.busy || radio.on === null} onChange={radio.onToggle} />
        </span>
      )}
    </div>
  );
}

const signalIcon = (signal: number): LucideIcon => (signal >= 75 ? Wifi : signal >= 50 ? WifiHigh : signal >= 25 ? WifiLow : WifiZero);

/** « Wi-Fi … »: visible networks, connect with a saved (or open) profile, disconnect. A secured network
 *  Windows has no profile for needs its password typed in Windows' own Wi-Fi page. */
export function WifiView({ radioOn, onBack, openPage, radio }: { radioOn: boolean | null; onBack?: () => void; openPage: (uri: string) => void; radio?: RadioSwitch }) {
  const { t } = useI18n();
  const [nets, setNets] = useState<WifiNetwork[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => void (alive.current = false);
  }, []);

  const load = useCallback((rescan: boolean) => {
    if (rescan) setScanning(true);
    ipc
      .wifiNetworks(rescan)
      .then((list) => {
        if (!alive.current) return;
        setNets(list);
        setError(null);
      })
      .catch((e) => alive.current && setError(errorMessage(e)))
      .finally(() => {
        // A scan settles within ~4 s: read the list again once it has.
        if (rescan)
          window.setTimeout(() => {
            if (!alive.current) return;
            setScanning(false);
            load(false);
          }, 4000);
      });
  }, []);
  useEffect(() => {
    if (radioOn !== false) load(true);
  }, [load, radioOn]);

  const act = (net: WifiNetwork) => {
    setBusy(net.ssid);
    const call = net.connected ? ipc.wifiDisconnect() : ipc.wifiConnect(net.ssid);
    call
      .then(() =>
        window.setTimeout(() => {
          if (!alive.current) return;
          setBusy(null);
          load(false);
        }, 2500),
      )
      .catch((e) => {
        setBusy(null);
        if (errorMessage(e) === "password") openPage("ms-settings:network-wifi");
        else setError(errorMessage(e));
      });
  };

  const note = (text: string, link?: { label: string; uri: string }) => (
    <div className="px-2.5 py-5 text-center text-[12px] leading-snug lb-muted">
      {text}
      {link && (
        <button className="lb-focus mt-2 block w-full border-none bg-transparent text-[12px] font-semibold" style={{ color: "var(--lb-accent)" }} onClick={() => openPage(link.uri)}>
          {link.label}
        </button>
      )}
    </div>
  );

  return (
    <div role="dialog" aria-label={t("sysmenu.wifi")} data-testid="wifi-view">
      <SubHeader title={t("sysmenu.wifi")} onBack={onBack} radio={radio} action={radioOn === false ? undefined : { label: t("net.rescan"), icon: RefreshCw, onClick: () => load(true), spinning: scanning }} />
      <Separator />
      {radioOn === false ? (
        note(t("net.wifiOff"))
      ) : error === "location" ? (
        note(t("net.location"), { label: t("net.locationOpen"), uri: "ms-settings:privacy-location" })
      ) : error && !nets ? (
        note(error)
      ) : !nets ? (
        note(t("net.scanning"))
      ) : nets.length === 0 ? (
        note(t("net.empty"))
      ) : (
        <div className="max-h-[296px] overflow-y-auto" role="list" aria-label={t("net.networks")}>
          {nets.map((n) => {
            const Icon = signalIcon(n.signal);
            const state = n.connected ? t("sysmenu.connected") : n.saved ? t("net.saved") : n.secured ? t("net.secured") : t("net.open");
            return (
              <div key={n.ssid} role="listitem" data-testid="wifi-net" className="lb-row flex items-center gap-2.5 px-2 py-[5px]" style={{ borderRadius: INNER, opacity: busy && busy !== n.ssid ? 0.55 : 1 }}>
                <Icon size={16} strokeWidth={STROKE} className="shrink-0" style={{ color: n.connected ? "var(--lb-accent)" : "var(--lb-muted)" }} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12px] font-medium">{n.ssid}</span>
                  <span className="flex items-center gap-1 text-[10.5px] lb-muted">
                    {n.secured && <Lock size={9} strokeWidth={2.2} className="shrink-0" />}
                    {state}
                  </span>
                </span>
                <button
                  className="lb-focus shrink-0 border-none px-2.5 py-1 text-[11px] font-semibold"
                  style={{ borderRadius: INNER - 4, background: n.connected ? "rgb(255 255 255 / 0.08)" : "var(--lb-accent)", color: n.connected ? "var(--lb-text)" : "#fff" }}
                  disabled={busy !== null}
                  onClick={() => act(n)}
                >
                  {busy === n.ssid ? "…" : n.connected ? t("net.disconnect") : t("net.connect")}
                </button>
              </div>
            );
          })}
        </div>
      )}
      {error && nets && error !== "location" && (
        <div className="px-2.5 pb-1 text-[11px]" style={{ color: "var(--lb-red)" }}>
          {error}
        </div>
      )}
      <Separator />
      <WinxRow testId="wifi-settings" label={t("sysmenu.openSettings", { label: t("sysmenu.wifi") })} chevron onClick={() => openPage("ms-settings:network-wifi")} />
    </div>
  );
}

const BT_ICONS: Record<string, LucideIcon> = { audio: Headphones, mouse: Mouse, keyboard: Keyboard, phone: Smartphone, controller: Gamepad2, computer: Laptop };

/** « Bluetooth … »: paired devices and whether each is connected, then the devices nearby with « Pair ». Windows has
 *  no public API for another app to connect a paired device, so a paired row opens Windows' Bluetooth page; a device
 *  that needs a PIN to pair does too. */
export function BluetoothView({ radioOn, onBack, openPage, radio }: { radioOn: boolean | null; onBack?: () => void; openPage: (uri: string) => void; radio?: RadioSwitch }) {
  const { t } = useI18n();
  const [devices, setDevices] = useState<BtDevice[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pairing, setPairing] = useState<string | null>(null);
  // Nearby devices come from a ~6 s scan, apart from the paired list (instant). null = scanning.
  const [found, setFound] = useState<BtDevice[] | null>([]);
  const scan = useRef(0);
  const load = useCallback(() => {
    setError(null);
    ipc
      .bluetoothDevices()
      .then(setDevices)
      .catch((e) => setError(errorMessage(e)));
    const id = ++scan.current; // a rescan or a closed view drops an older scan's answer
    if (radioOn === false) return setFound([]);
    setFound(null);
    ipc
      .bluetoothNearby()
      .then((d) => scan.current === id && setFound(d))
      .catch(() => scan.current === id && setFound([]));
  }, [radioOn]);
  // Reloaded when the radio comes on: nothing is listed nearby while it is off.
  useEffect(() => {
    load();
    return () => void scan.current++;
  }, [load]);
  const pair = (d: BtDevice) => {
    setPairing(d.id);
    ipc
      .bluetoothPair(d.id)
      .then(load)
      .catch((e) => (errorMessage(e) === "pin" ? openPage("ms-settings:bluetooth") : setError(errorMessage(e))))
      .finally(() => setPairing(null));
  };
  const paired = devices?.filter((d) => d.paired) ?? [];
  const scanning = found === null && radioOn !== false;
  const nearby = radioOn === false ? [] : (found ?? []);

  const empty = (text: string) => <div className="px-2.5 py-5 text-center text-[12px] lb-muted">{text}</div>;

  return (
    <div role="dialog" aria-label={t("sysmenu.bluetooth")} data-testid="bt-view">
      <SubHeader title={t("sysmenu.bluetooth")} onBack={onBack} radio={radio} action={{ label: t("net.rescan"), icon: RefreshCw, onClick: load }} />
      <Separator />
      {radioOn === false && <div className="px-2.5 pb-1 pt-1 text-[11px] lb-muted">{t("bt.off")}</div>}
      {error ? (
        empty(error)
      ) : !devices ? (
        empty(t("common.loading"))
      ) : paired.length === 0 && nearby.length === 0 && !scanning ? (
        empty(t("bt.empty"))
      ) : (
        <div className="max-h-[296px] overflow-y-auto">
        <div role="list" aria-label={t("bt.devices")}>
          {paired.map((d) => {
            const Icon = BT_ICONS[d.kind] ?? Bluetooth;
            return (
              <button
                key={d.id}
                role="listitem"
                data-testid="bt-device"
                className="lb-row lb-focus flex w-full items-center gap-2.5 border-none bg-transparent px-2 py-[5px] text-start"
                style={{ borderRadius: INNER, color: "var(--lb-text)" }}
                title={t("bt.manage")}
                onClick={() => openPage("ms-settings:bluetooth")}
              >
                <Icon size={16} strokeWidth={STROKE} className="shrink-0" style={{ color: d.connected ? "var(--lb-accent)" : "var(--lb-muted)" }} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12px] font-medium">{d.name}</span>
                  <span className="block text-[10.5px] lb-muted">{d.connected ? t("sysmenu.connected") : t("bt.paired")}</span>
                </span>
                <ChevronRight size={14} strokeWidth={STROKE} className="rtl-flip shrink-0 lb-faint" />
              </button>
            );
          })}
        </div>
        {(nearby.length > 0 || scanning) && (
          <div role="list" aria-label={t("bt.nearby")} aria-busy={scanning}>
            <div className="px-2 pb-0.5 pt-1.5 text-[10.5px] font-semibold uppercase tracking-wide lb-muted">{t("bt.nearby")}</div>
            {scanning && <div className="px-2 py-[5px] text-[11px] lb-muted">{t("bt.searching")}</div>}
            {nearby.map((d) => {
              const Icon = BT_ICONS[d.kind] ?? Bluetooth;
              return (
                <div key={d.id} role="listitem" data-testid="bt-nearby" className="lb-row flex items-center gap-2.5 px-2 py-[5px]" style={{ borderRadius: INNER, opacity: pairing && pairing !== d.id ? 0.55 : 1 }}>
                  <Icon size={16} strokeWidth={STROKE} className="shrink-0 lb-muted" />
                  <span className="min-w-0 flex-1 truncate text-[12px] font-medium">{d.name}</span>
                  <button
                    className="lb-focus shrink-0 border-none px-2.5 py-1 text-[11px] font-semibold"
                    style={{ borderRadius: INNER - 4, background: "var(--lb-accent)", color: "#fff" }}
                    disabled={pairing !== null}
                    onClick={() => pair(d)}
                  >
                    {pairing === d.id ? "…" : t("bt.pair")}
                  </button>
                </div>
              );
            })}
          </div>
        )}
        </div>
      )}
      <Separator />
      <button className="lb-row lb-focus flex w-full items-center gap-2.5 border-none bg-transparent px-2 py-[5px] text-start" style={{ borderRadius: INNER, color: "var(--lb-text)" }} onClick={() => openPage("ms-settings:bluetooth")}>
        <Plus size={15} strokeWidth={STROKE} className="shrink-0 lb-muted" />
        <span className="text-[12px] font-medium">{t("bt.add")}</span>
      </button>
    </div>
  );
}

function SystemMenuBody({ onClose, onChoosePhoto, availableHeight, menuWidth, onNeed }: { onClose: () => void; onChoosePhoto: () => void; availableHeight: number; menuWidth: number; onNeed: (height: number) => void }) {
  // The height the content wants, so the card can stretch instead of scrolling.
  const bodyRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    const measure = () => {
      let total = 16;
      for (const child of body.children) {
        if (child instanceof HTMLElement && !["absolute", "fixed"].includes(getComputedStyle(child).position)) total += Math.max(child.offsetHeight, child.scrollHeight);
      }
      onNeed(total);
    };
    const observer = new ResizeObserver(measure);
    for (const child of body.children) observer.observe(child);
    measure();
    return () => observer.disconnect();
  });
  const { t, lang } = useI18n();
  const settings = useSettings();
  const { state, toggle, busy, last } = useRadios();
  const [confirm, setConfirm] = useState<"restart" | "shutdown" | null>(null);
  const [view, setView] = useState<"main" | "wifi" | "bluetooth">("main");
  const [powerMenu, setPowerMenu] = useState(false);
  const [query, setQuery] = useState("");
  const [pasteMenu, setPasteMenu] = useState(false);
  const [results, setResults] = useState<AppHit[]>([]);
  /** The query `results` answer: the old list stays on screen until the new one lands (no flashing). */
  const [resultsFor, setResultsFor] = useState("");
  const [pinned, setPinned] = useState<{ name: string; path: string; iconKey: string }[]>([]);
  const [userName, setUserName] = useState("");
  const [windowsPhoto, setWindowsPhoto] = useState<string | null>(null);
  const [profileMenu, setProfileMenu] = useState(false);
  const [cellMenu, setCellMenu] = useState<{ x: number; y: number; path: string; name: string } | null>(null);
  const [tiles, setTiles] = useState<string[]>(loadTiles);
  const [editTiles, setEditTiles] = useState(false);
  const toggleTile = (id: string) => setTiles((old) => {
    if (old.length === 1 && old[0] === id) return old; // the last one stays, so there is something to right-click
    const next = old.includes(id) ? old.filter((x) => x !== id) : [...old, id];
    try { localStorage.setItem(TILES_KEY, JSON.stringify(next)); } catch { /* storage unavailable: kept until restart */ }
    return next;
  });
  const searchRef = useRef<HTMLInputElement | null>(null);
  const appListRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    // Start opens with the caret in the search box; the native-options list focuses its first row.
    if (view === "main") searchRef.current?.focus({ preventScroll: true });
  }, [view]);

  // The menu keeps its own pins; the app bar's are only read to label the context menu.
  const [barPins, setBarPins] = useState<string[]>([]);
  const loadPins = () => void ipc
    .listStartPins()
    .then((pins) => setPinned(pins.map((p) => ({ name: p.name, path: p.path, iconKey: p.path }))))
    .catch(() => undefined);
  const loadBarPins = () => void ipc
    .listApps()
    .then((apps) => setBarPins(apps.flatMap((a) => (a.pinnedPath ? [a.pinnedPath.toLowerCase()] : []))))
    .catch(() => undefined);
  const pinError = (err: unknown) => void ipc.pushToast({ id: "start-pin", kind: "system", title: errorMessage(err) });
  const isPinned = (path: string) => pinned.some((p) => p.path.toLowerCase() === path.toLowerCase());
  const togglePin = (path: string, name: string) =>
    void (isPinned(path) ? ipc.unpinStart(path) : ipc.pinStart(path, name)).then(loadPins, pinError);
  const isOnBar = (path: string) => barPins.includes(path.toLowerCase());
  const toggleBarPin = (path: string, name: string) =>
    void (isOnBar(path) ? ipc.unpinApp(path) : ipc.pinApp(path, name, path)).then(loadBarPins, pinError);
  // Windows' file dialog takes the focus and closes the menu; the pin still lands.
  const addProgram = () => void ipc.pickProgram()
    .then((path) => (path ? ipc.pinStart(path, path.split("\\").pop()!.replace(/\.(exe|lnk)$/i, "")).then(loadPins) : undefined))
    .catch(pinError);

  useEffect(() => {
    loadPins();
    loadBarPins();
    void ipc.userDisplayName().then(setUserName).catch(() => undefined);
    void ipc.userAccountPicture().then(setWindowsPhoto).catch(() => undefined);
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setResults([]);
      setResultsFor("");
      return;
    }
    let alive = true;
    // Short debounce: the index answers fast, this only spares a call per keystroke.
    const timer = window.setTimeout(() => {
      void ipc
        .searchInstalledApps(q)
        .then((r) => {
          if (!alive) return;
          setResults(r);
          setResultsFor(q);
        })
        .catch(() => {
          if (!alive) return;
          setResults([]);
          setResultsFor(q);
        });
    }, 90);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [query]);

  const settingsPage = (uri: string) => {
    onClose();
    void ipc.openTarget(uri).catch(() => undefined);
  };

  const power = (kind: PowerKind) => {
    onClose();
    ipc.powerAction(kind).catch((err) => {
      void ipc.pushToast({ id: `power-${kind}`, kind: "system", title: t("sysmenu.failed", { action: t(`sysmenu.${kind}`) }), subtitle: errorMessage(err) });
    });
  };

  const networkType = last?.networkType ?? "disconnected";
  const wifi = state("wifi");
  const wifiStatus = wifi === null ? t("sysmenu.unavailable") : networkType === "wifi" ? (last?.networkAdapter ? `${t("sysmenu.connected")} · ${last.networkAdapter}` : t("sysmenu.connected")) : wifi ? t("sysmenu.on") : t("sysmenu.off");
  const ethernet = networkType === "ethernet";
  const bluetooth = state("bluetooth");

  const powerItems: { kind: PowerKind; icon: LucideIcon }[] = [
    { kind: "lock", icon: Lock },
    { kind: "sleep", icon: MoonStar },
    { kind: "restart", icon: RotateCcw },
    { kind: "shutdown", icon: Power },
  ];

  const launch = (path: string, admin = false) => {
    onClose();
    (admin && canElevate(path) ? ipc.launchAppAdmin(path) : ipc.launchApp(path)).catch((err) =>
      void ipc.pushToast({ id: `launch-${path}`, kind: "system", title: t("sysmenu.failed", { action: path }), subtitle: errorMessage(err) }));
  };
  const hits = query.trim() ? results : null;
  const fresh = resultsFor === query.trim();
  const compact = availableHeight < 380;
  const searchOnly = Boolean(query.trim()) && (compact || menuWidth < 440);
  const showPins = !compact || hits !== null;
  const cellProps = (path: string, name: string) => ({
    onClick: (e: React.MouseEvent) => launch(path, e.ctrlKey && e.shiftKey),
    onContextMenu: (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setCellMenu({ x: e.clientX, y: e.clientY, path, name });
    },
  });

  // Always on top, across the whole menu (the Wi-Fi and Bluetooth lists too).
  const searchBar = (
      <label className="relative flex h-10 shrink-0 items-center gap-2.5 rounded-full px-4" onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); setPasteMenu(true); }} onBlur={() => setPasteMenu(false)} style={{ background: "rgb(0 0 0 / 0.22)", boxShadow: "inset 0 1px 2px rgb(0 0 0 / 0.35), inset 0 0 0 1px rgb(255 255 255 / 0.1)" }}>
        <Search size={16} strokeWidth={2.2} className="shrink-0" style={{ color: "var(--lb-accent)" }} />
        <input
          ref={searchRef}
          data-testid="sysmenu-search"
          value={query}
          spellCheck={false}
          placeholder={t("sysmenu.searchPlaceholder")}
          aria-label={t("sysmenu.searchPlaceholder")}
          className="min-w-0 flex-1 border-none bg-transparent text-[13px] outline-none placeholder:text-[var(--lb-muted)]"
          style={{ color: "var(--lb-text)" }}
          onChange={(e) => {
            setQuery(e.target.value);
            setView("main");
            if (appListRef.current) appListRef.current.scrollTop = 0;
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && fresh && hits?.[0]) launch(hits[0].path, e.ctrlKey && e.shiftKey);
            if (e.key === "Escape" && query) {
              e.preventDefault();
              e.stopPropagation();
              setQuery("");
            }
          }}
        />
        {pasteMenu && <button type="button" className="lb-menu lb-row lb-focus absolute start-2 top-full z-30 px-4 py-2 text-[13px]" onMouseDown={(e) => e.preventDefault()} onClick={async (e) => {
          e.preventDefault();
          setPasteMenu(false);
          try {
            const text = await navigator.clipboard.readText();
            const input = searchRef.current;
            if (!input) return;
            const start = input.selectionStart ?? query.length, end = input.selectionEnd ?? start;
            setQuery(query.slice(0, start) + text + query.slice(end));
            input.focus();
            requestAnimationFrame(() => input.setSelectionRange(start + text.length, start + text.length));
          } catch { searchRef.current?.focus(); }
        }}>Вставить</button>}
      </label>
  );

  if (view !== "main") return (
    <div className="flex flex-col gap-2">
      {searchBar}
      {view === "wifi"
        ? <WifiView radioOn={wifi} onBack={() => setView("main")} openPage={settingsPage} />
        : <BluetoothView radioOn={bluetooth} onBack={() => setView("main")} openPage={settingsPage} />}
    </div>
  );

  return (
    <div ref={bodyRef} role="dialog" aria-label={t("sysmenu.title")} data-testid="system-menu" className="lb-start-content relative flex flex-col" style={{ "--start-height": `${availableHeight}px` } as CSSProperties} data-compact={compact ? "" : undefined} data-search-only={searchOnly ? "" : undefined}>
      {searchBar}
      <div className="lb-start-main"><div className="lb-start-controls">
      {showPins && <><div className="lb-start-pins-title flex items-baseline px-2 pb-1 pt-4" data-hits={hits ? "" : undefined}>
        <span className="flex-1 text-[13px] font-semibold">{hits ? t("sysmenu.results") : t("sysmenu.pinned")}</span>
      </div>
      <div ref={appListRef} className="lb-start-pins grid content-start gap-1" role="list">
        {hits
          ? hits.map((hit, i) => <AppCell key={hit.path} testId="sysmenu-hit" name={hit.name} iconKey={hit.path} active={i === 0} {...cellProps(hit.path, hit.name)} />)
          : pinned.map((app) => <AppCell key={app.path} testId="sysmenu-pin" name={app.name} iconKey={app.iconKey} {...cellProps(app.path, app.name)} />)}
        {!hits && (
          <button data-testid="sysmenu-pin-add" type="button" aria-label={lang === "ru" ? "Добавить" : "Add"} className="lb-start-add lb-focus flex min-w-0 flex-col items-center gap-1.5 px-1 pb-1.5 pt-2.5" onClick={addProgram}>
            <span className="flex h-[34px] w-[34px] items-center justify-center"><Plus size={20} strokeWidth={STROKE} /></span>
            <span className="w-full truncate text-center text-[11px] leading-tight">{lang === "ru" ? "Добавить" : "Add"}</span>
          </button>
        )}
        {hits && !fresh && hits.length === 0 && [0, 1, 2, 3, 4, 5].map((i) => <span key={i} aria-hidden className="lb-search-ghost" style={{ animationDelay: `${i * 80}ms` }} />)}
        {(hits ? fresh && hits.length === 0 : pinned.length === 0) && (
          <div className="col-span-6 px-2 py-6 text-center text-[12px] lb-muted">{hits ? t("search.noResults") : t("sysmenu.noPins")}</div>
        )}
      </div></>}
      {cellMenu && (
        <ContextMenu
          x={cellMenu.x}
          y={cellMenu.y}
          preferUp={false}
          onClose={() => setCellMenu(null)}
          items={[
            isPinned(cellMenu.path)
              ? { id: "unpin-start", label: t("apps.unpinStart"), icon: PinOff, onSelect: () => togglePin(cellMenu.path, cellMenu.name) }
              : { id: "pin-start", label: t("apps.pinStart"), icon: Pin, onSelect: () => togglePin(cellMenu.path, cellMenu.name) },
            isOnBar(cellMenu.path)
              ? { id: "unpin", label: t("apps.unpin"), icon: PinOff, onSelect: () => toggleBarPin(cellMenu.path, cellMenu.name) }
              : { id: "pin", label: t("apps.pin"), icon: Pin, onSelect: () => toggleBarPin(cellMenu.path, cellMenu.name) },
            { id: "admin", label: t("apps.runAsAdmin"), icon: ShieldCheck, disabled: !canElevate(cellMenu.path), onSelect: () => launch(cellMenu.path, true) },
            uninstallItem(cellMenu.path, cellMenu.name, (message) => void ipc.pushToast({ id: `uninstall-${cellMenu.path}`, kind: "system", title: message }), onClose),
          ]}
        />
      )}

      {/* The buttons the person picked (Start menu -> "Change buttons"). */}
      <div className="lb-start-options mt-2 grid gap-1.5" role="group" aria-label={t("sysmenu.appearance")} title={lang === "ru" ? "Правый клик: изменить кнопки" : "Right-click to change buttons"}
        onContextMenu={(e) => { e.preventDefault(); setEditTiles((v) => !v); }}>
        {tiles.map((id) => {
          if (id === "network") return <Fragment key={id}>{ethernet ? (
          <OptionRow testId="sysmenu-ethernet" icon={EthernetPort} label={t("sysmenu.ethernet")} title={`${t("sysmenu.ethernet")} · ${t("sysmenu.connected")}`} onClick={() => settingsPage("ms-settings:network-ethernet")} onMore={wifi === null ? undefined : () => setView("wifi")} moreLabel={t("net.networks")} />
        ) : (
          <OptionRow testId="sysmenu-wifi" icon={wifi === false ? WifiOff : Wifi} label={t("sysmenu.wifi")} title={`${t("sysmenu.wifi")} · ${wifiStatus}`} checked={wifi} busy={busy === "wifi"} onClick={() => void toggle("wifi")} onMore={() => setView("wifi")} moreLabel={t("net.networks")} />
        )}</Fragment>;
          if (id === "bluetooth") return <Fragment key={id}><OptionRow
          testId="sysmenu-bluetooth"
          icon={Bluetooth}
          label={t("sysmenu.bluetooth")}
          title={`${t("sysmenu.bluetooth")} · ${bluetooth === null ? t("sysmenu.unavailable") : bluetooth ? t("sysmenu.on") : t("sysmenu.off")}`}
          checked={bluetooth}
          busy={busy === "bluetooth"}
          onClick={() => void toggle("bluetooth")}
          onMore={() => setView("bluetooth")}
          moreLabel={t("bt.devices")}
        /></Fragment>;
          if (id === "capture") return <Fragment key={id}><OptionRow testId="sysmenu-capture" icon={ScreenShare} label={t("sysmenu.captureVisible")} title={t("sysmenu.captureVisibleHint")} checked={settings?.captureVisible ?? false} onClick={() => void patchSettings((x) => ({ ...x, captureVisible: !x.captureVisible }))} /></Fragment>;
          if (id === "winsettings") return <Fragment key={id}><OptionRow testId="sysmenu-windows-settings" icon={Settings} label={t("sysmenu.windowsSettings")} title={t("sysmenu.windowsSettings")} onClick={() => settingsPage("ms-settings:")} /></Fragment>;
          const tile = EXTRA_TILES.find((x) => x.id === id);
          if (!tile) return null;
          const label = lang === "ru" ? tile.ru : tile.en;
          const airplane = id === "airplane";
          const flying = bluetooth === false && wifi !== true;
          const page: Record<string, string> = { accessibility: "ms-settings:easeofaccess", power: "ms-settings:powersleep", nightlight: "ms-settings:nightlight" };
          return <OptionRow key={id} testId={`sysmenu-${id}`} icon={tile.icon} label={label} title={label} checked={airplane ? flying : undefined}
            onClick={() => {
              if (airplane) {
                // Same as Windows: every radio off, and back on the second press.
                if (wifi !== null && wifi === !flying) void toggle("wifi");
                if (bluetooth !== null && bluetooth === !flying) void toggle("bluetooth");
              } else if (id === "captions") void ipc.liveCaptions().catch(() => undefined);
              else settingsPage(page[id]!);
            }} />;
        })}
      </div>
      {editTiles && (
        <div className="dfx-edit dfx-fx mt-2 flex flex-wrap justify-center gap-1" onContextMenu={(e) => { e.preventDefault(); setEditTiles(false); }}>
          {ALL_TILES.map((x, n) => {
            const on = tiles.includes(x.id);
            return <button key={x.id} type="button" aria-pressed={on} className="dfx-pill lb-focus" style={{ animationDelay: `${n * 25}ms` }}
              onClick={() => toggleTile(x.id)}>{on ? "✓ " : "+ "}{lang === "ru" ? x.ru : x.en}</button>;
          })}
          <button type="button" className="dfx-pill dfx-pill-done lb-focus" style={{ animationDelay: `${ALL_TILES.length * 25}ms` }} onClick={() => setEditTiles(false)}>{lang === "ru" ? "Готово ^_^" : "Done ^_^"}</button>
        </div>
      )}
      {compact && !hits && pinned.length > 0 && (
        <div className="dfx-mini mt-1.5" role="list">
          {pinned.map((app) => <AppCell key={app.path} testId="sysmenu-pin" name={app.name} iconKey={app.iconKey} {...cellProps(app.path, app.name)} />)}
        </div>
      )}

      </div><StartMenuArtwork /></div>

      {/* Footer band, as on Start: the user on the left, settings and power on the right. */}
      <div className="lb-start-footer -mx-[14px] -mb-[14px] mt-3 flex items-center gap-1 px-4 py-2.5" style={{ background: "rgb(0 0 0 / 0.2)", borderTop: "1px solid rgb(255 255 255 / 0.08)", borderRadius: `0 0 ${RADIUS}px ${RADIUS}px` }}>
        <button
          data-testid="sysmenu-account"
          className="lb-row lb-focus flex min-w-0 items-center gap-2.5 border-none bg-transparent py-1 ps-1 pe-3"
          style={{ borderRadius: 999, color: "var(--lb-text)" }}
          title={t("sysmenu.account")}
          aria-expanded={profileMenu}
          onClick={() => setProfileMenu((v) => !v)}
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full" style={{ background: "rgb(255 255 255 / 0.85)", color: "#3a3a40" }}>
            {(settings?.profileAvatar || windowsPhoto) ? <img src={settings?.profileAvatar || windowsPhoto || undefined} alt="" className="h-full w-full object-cover" /> : <User size={17} strokeWidth={2.2} />}
          </span>
          <span className="truncate text-[12.5px] font-medium">{userName}</span>
        </button>
        <span className="min-w-0 flex-1" />
        <StartFolderShortcuts folders={settings?.startFolders ?? DEFAULT_START_FOLDERS} onClose={onClose} />
        {(settings?.startDotflexSettings ?? true) && <FooterButton testId="sysmenu-dotflex-settings" icon={SlidersHorizontal} label={t("sysmenu.dotflexSettings")} onClick={() => { onClose(); openSettings("general"); }} />}
        <FooterButton testId="sysmenu-power" icon={Power} label={t("sysmenu.power")} expanded={powerMenu} onClick={() => { setPowerMenu((o) => !o); setConfirm(null); }} />
      </div>
      {profileMenu && (
        <div className="lb-menu dfx-flyout absolute bottom-[48px] start-0 z-10 flex min-w-[210px] flex-col gap-1 p-1.5">
          <button className="lb-row lb-focus px-3 py-2 text-start text-[12px]" onClick={() => { setProfileMenu(false); onChoosePhoto(); }}><ImageIcon size={15} aria-hidden />{t("profile.changePhoto")}</button>
          <button className="lb-row lb-focus px-3 py-2 text-start text-[12px]" onClick={() => { void patchSettings((x) => ({ ...x, profileAvatar: null })); setProfileMenu(false); }}><RotateCcw size={15} aria-hidden />{t("profile.resetPhoto")}</button>
          <button className="lb-row lb-focus px-3 py-2 text-start text-[12px]" onClick={() => settingsPage("ms-settings:yourinfo")}><User size={15} aria-hidden />{t("sysmenu.account")}</button>
        </div>
      )}

      {/* Power flyout above the power button, as on Start. */}
      {powerMenu && (
        <div data-testid="sysmenu-power-menu" role="menu" aria-label={t("sysmenu.power")} className="lb-menu dfx-flyout absolute bottom-[46px] end-0 z-10 w-[min(180px,90%)]" style={{ padding: 6 }}>
          {confirm ? (
            <div data-testid="sysmenu-confirm" className="px-1.5 pb-1 pt-1.5" role="alertdialog" aria-label={t(`sysmenu.${confirm}`)}>
              <div className="pb-2.5 text-[12px] leading-snug">{confirm === "restart" ? t("sysmenu.confirmRestart") : t("sysmenu.confirmShutdown")}</div>
              <div className="flex items-center justify-end gap-3">
                <button data-testid="sysmenu-confirm-cancel" className="lb-focus border-none bg-transparent px-1 py-1 text-[12px] lb-muted" onClick={() => setConfirm(null)} autoFocus>
                  {t("sysmenu.cancel")}
                </button>
                <button
                  data-testid="sysmenu-confirm-ok"
                  className="lb-focus border-none px-3 py-1.5 text-[12px] font-semibold"
                  style={{ borderRadius: 8, background: "var(--lb-red)", color: "#fff" }}
                  onClick={() => power(confirm)}
                >
                  {t(`sysmenu.${confirm}`)}
                </button>
              </div>
            </div>
          ) : (
            powerItems.map(({ kind, icon: Icon }) => (
              <button
                key={kind}
                role="menuitem"
                data-testid={`sysmenu-${kind}`}
                className="lb-row lb-focus flex w-full items-center gap-2.5 border-none bg-transparent px-2.5 py-2 text-start"
                style={{ borderRadius: 8, color: kind === "shutdown" ? "var(--lb-red)" : "var(--lb-text)" }}
                onClick={() => (kind === "restart" || kind === "shutdown" ? setConfirm(kind) : power(kind))}
              >
                <Icon size={16} strokeWidth={STROKE} />
                <span className="text-[12.5px]">{kind === "sleep" ? t("sysmenu.sleepFull") : t(`sysmenu.${kind}`)}</span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Real glass under the Start menu (glass themes): the backend captures the desktop behind the card (the
 * panel region Settings uses; Settings keeps it while open) and this paints it blurred, saturated and
 * dimmed by its luminance, under a light sheen and the specular rim. Until a frame lands (or without
 * capture) the card keeps its frosted `--lb-menu` surface.
 */
function MenuGlass() {
  const ref = useRef<HTMLDivElement | null>(null);
  const [state, setState] = useState<BackdropState>("pending");
  useEffect(() => {
    const card = ref.current?.parentElement;
    if (!card) return;
    let timer = 0;
    const send = () => {
      window.clearTimeout(timer);
      // After the liquid opening (440 ms): the card is scaled while it plays.
      timer = window.setTimeout(() => {
        const r = card.getBoundingClientRect();
        if (!isExtraDock) void ipc.setMenuBackdrop([r.left, r.top, r.width, r.height]).catch(() => undefined);
      }, 480);
    };
    const observer = new ResizeObserver(send);
    observer.observe(card);
    send();
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
      void ipc.setMenuBackdrop(null).catch(() => undefined);
    };
  }, []);
  return (
    <div
      ref={ref}
      aria-hidden
      data-state={state}
      className="lb-menu-glass lb-glass-rim pointer-events-none overflow-hidden"
      // Inline: `.lb-glass-rim` sets `position: relative`, which would collapse the layer to 0 px.
      style={{ position: "absolute", inset: 0, borderRadius: RADIUS }}
    >
      <PanelBackdrop onState={setState} />
      <div className="lb-menu-glass-veil absolute inset-0" />
      <AudioSpectrumSurface maxHeight={96} />
    </div>
  );
}

/** Natural width / height of `url` (null until loaded, or with no url); the decoded picture is dropped at once. */
export function WindowsButton() {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLButtonElement | null>(null);
  const [viewportWidth, setViewportWidth] = useState(window.innerWidth);
  const [viewportHeight, setViewportHeight] = useState(window.innerHeight);
  const [menuSize, setMenuSize] = useState<{ width: number; height: number } | null>(null);
  useEffect(() => {
    const resize = () => { setViewportWidth(window.innerWidth); setViewportHeight(window.innerHeight); };
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  const settings = useSettings();
  const glass = settings ? (THEMES[settings.theme]?.usesGlassShader ?? false) && !settings.clearMode : false;
  const winKey = settings?.winKeyMenu === true && !isExtraDock;
  // « La touche Windows ouvre le menu Dotflex »: every lone Win press toggles this menu like Start (the backend
  // already brought the dock to the front, so the search box gets the caret). It flips the real open state, so a
  // menu closed by a click outside or Esc opens again on the next press. Windows Start never opens from a lone press.
  useEffect(() => (winKey ? acquireWinKey() : undefined), [winKey]);
  useEffect(() => (winKey ? subscribe("winkey:press", () => {
    setMenu(null);
    setOpen((o) => {
      if (o) void ipc.winKeyReturn().catch(() => undefined);
      return !o;
    });
  }) : undefined), [winKey]);
  // Esc over a fullscreen app: the app gets the keyboard back (no-op otherwise).
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") void ipc.winKeyReturn().catch(() => undefined); };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open]);

  // Custom picture (right-click menu): a GIF / PNG / JPG / WebP stored like the Image Frame widget's
  // (`widget_media`, served by wgmedia://, settings keep only the file name). Square tile or a wide banner.
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  useLayoutEffect(() => {
    setHub({ startMenuOpen: open || menu !== null });
    return () => setHub({ startMenuOpen: false });
  }, [open, menu]);
  const [hover, setHover] = useState(false);
  const photoInput = useRef<HTMLInputElement | null>(null);
  const position = useHub((s) => s.position);
  const hidden = useHub((s) => s.fullscreen && !(s.autoHidden && s.startMenuOpen));
  const image = settings?.startButtonImagePath ?? null;
  // The Zero Two theme brings its own wide Start picture.
  const zero = settings?.theme === "blood";
  const url = zero ? "/blood-start.jpg" : image ? convertFileSrc(image, "wgmedia") : null;
  const sideDock = position === "left" || position === "right";
  const dimensions = startMenuDimensions(viewportWidth, settings?.startSystemItems ?? false, sideDock, menuSize?.width ?? settings?.startMenuWidth);
  const maxStartWidth = startMenuDimensions(viewportWidth, settings?.startSystemItems ?? false, sideDock, 900).startWidth;
  const menuHeight = menuSize?.height ?? settings?.startMenuHeight ?? 0;
  const [need, setNeed] = useState(0);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const stretched = menuHeight > 0 && need > menuHeight + 4;
  const wasStretched = useRef(false);
  useEffect(() => {
    if (wasStretched.current === stretched) return;
    wasStretched.current = stretched;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    cardRef.current?.animate([{ scale: "1 1" }, { scale: "1.035 .965" }, { scale: ".98 1.02" }, { scale: "1.008 .994" }, { scale: "1 1" }], { duration: 520, easing: "ease-out" });
  }, [stretched]);
  const availableHeight = Math.min(menuHeight || Infinity, Math.max(240, viewportHeight - 80));
  const saveMenuSize = (size: { width: number; height: number }) => {
    setMenuSize(size);
    void patchSettings((s) => ({ ...s, startMenuWidth: size.width, startMenuHeight: size.height }))
      .catch(() => undefined).finally(() => setMenuSize(null));
  };
  const shown = url;
  const fit = !zero && settings?.startButtonFit === "contain" ? "contain" : "cover";
  const iconTile = {
    // The mark sits on the bar's own colour (the glyph takes the theme's text colour, so it stays readable).
    background: "var(--lb-surface)",
    borderColor: "var(--lb-track)",
    boxShadow: "inset 0 1px 0 rgb(255 255 255 / 0.16)",
    borderRadius: "calc((var(--lb-height) - 2 * var(--lb-padding) - 2px) * 0.22)",
  };
  // Width in square tiles, dragged from the button's end edge (live while dragging, saved on release).
  const [dragRatio, setDragRatio] = useState<number | null>(null);
  const ratio = sideDock ? 1 : zero ? 3 : (dragRatio ?? clamp(settings?.startButtonWidth ?? 1, 1, 4));
  const startDrag = (e: ReactPointerEvent<HTMLSpanElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const handle = e.currentTarget;
    handle.setPointerCapture(e.pointerId);
    const tile = (ref.current?.getBoundingClientRect().width ?? 1) / ratio;
    const x0 = e.clientX;
    const dir = document.dir === "rtl" ? -1 : 1;
    let last = ratio;
    const move = (ev: PointerEvent) => {
      last = Math.round(clamp(ratio + (dir * (ev.clientX - x0)) / tile, 1, 4) * 20) / 20;
      setDragRatio(last);
    };
    const up = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", up);
      handle.removeEventListener("pointercancel", up);
      void patchSettings((s) => ({ ...s, startButtonWidth: last })).finally(() => setDragRatio(null));
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", up);
    handle.addEventListener("pointercancel", up);
  };
  const eco = settings?.ecoMode === true;
  const changePhoto = async (file?: File) => {
    if (!file) return;
    try {
      if (!file.type.startsWith("image/") || file.size > 20 * 1024 * 1024) throw new Error();
      if (file.type === "image/gif" || /\.gif$/i.test(file.name)) {
        const profileAvatar = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
        if (!await patchSettings((x) => ({ ...x, profileAvatar }))) throw new Error();
        return;
      }
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 256;
      const context = canvas.getContext("2d");
      if (!context) { bitmap.close(); throw new Error(); }
      const side = Math.min(bitmap.width, bitmap.height);
      context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 256, 256);
      bitmap.close();
      const profileAvatar = canvas.toDataURL("image/png");
      if (!await patchSettings((x) => ({ ...x, profileAvatar }))) throw new Error();
    } catch {
      void ipc.pushToast({ id: "profile-photo", kind: "system", title: t("profile.photoError") }).catch(() => undefined);
    }
  };

  const openWindowsOption = (id: string, label: string) => {
    void ipc.openWinxItem(id).catch((err) => {
      void ipc.pushToast({ id: `winx-${id}`, kind: "system", title: t("sysmenu.failed", { action: label }), subtitle: errorMessage(err) });
    });
  };
  const systemItems: MenuItem[] = WINX.filter((id) => id !== null).map((id) => ({
      id: `winx-${id}`, label: t(`winx.${id}`),
      separatorBefore: id === "taskmgr",
      onSelect: () => openWindowsOption(id, t(`winx.${id}`)),
    }));
  const menuItems: MenuItem[] = [
    ...(!(settings?.startSystemItems ?? false) ? systemItems : []),

  ];

  return (
    <>
      <button
        ref={ref}
        data-testid="windows-button"
        data-no-drag
        className={`lb-winbtn lb-focus flex shrink-0 items-center justify-center${url ? " overflow-hidden" : ""}`}
        style={{ ...(ratio !== 1 ? { width: `calc((var(--lb-height) - 2 * var(--lb-padding) - 2px) * ${ratio})` } : null), ...(!url ? iconTile : null) }}
        title={t("sysmenu.button")}
        aria-label={t("sysmenu.button")}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => { setMenu(null); setOpen((o) => !o); }}
        onContextMenu={(e) => {
          // The Start button's own menu, not the dock's.
          e.preventDefault();
          e.stopPropagation();
          setOpen(false);
          setMenu({ x: e.clientX, y: e.clientY });
        }}
        onPointerEnter={() => setHover(true)}
        onPointerLeave={() => setHover(false)}
      >
        {!shown ? (
          <span className="flex aspect-square h-full shrink-0 items-center justify-center">
            <StartSoundGlyph />
          </span>
        ) : hidden ? null : eco && !hover && mayAnimate(shown) ? (
          // « Mode économie »: an animated picture plays only under the pointer, like the Image Frame.
          <StillFrame url={shown} fit={fit} ratio={ratio} />
        ) : (
          <img src={shown} alt="" draggable={false} className="absolute inset-0 h-full w-full" style={{ objectFit: fit, padding: fit === "contain" ? 3 : 0 }} />
        )}
        {!sideDock && (
          // Drag this edge to widen / narrow the button, like resizing a widget.
          <span aria-hidden className="lb-winbtn-grip" onPointerDown={startDrag} onClick={(e) => e.stopPropagation()} />
        )}
      </button>
      {/* Outside the menu: the file dialog blurs the dock, which closes the menu before the input's change event. */}
      <input ref={photoInput} type="file" accept="image/*" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; void changePhoto(file); }} />
      {menu && <ContextMenu x={menu.x} y={menu.y} items={menuItems} hideIcons anchor={ref} edge={position} preferUp={position === "bottom"} onClose={() => setMenu(null)} />}
      {!menu && <Popover suppressNativeContextMenu anchor={ref} alignToBar={settings?.startMenuPosition === "center"}
        horizontalMargin={dimensions.margin} centerOffset={dimensions.centerOffset}
        open={open} onClose={() => setOpen(false)} width={dimensions.width}
        surface={{ padding: 0, background: "transparent", border: "none", boxShadow: "none", backdropFilter: "none", WebkitBackdropFilter: "none" }}
        testId="system-menu-popover">
        <div className={dimensions.beside ? "lb-start-menu-group" : undefined}>
        {dimensions.beside && <StartSystemPanels width={dimensions.panelWidth} items={systemItems} onSelect={() => setOpen(false)} />}
        <div ref={cardRef} data-start-menu-card className="relative" style={{ ...SURFACE, width: dimensions.startWidth, flex: "0 0 auto",
          height: menuHeight > 0 ? Math.min(Math.max(menuHeight, need), Math.max(240, window.innerHeight - 80)) : undefined,
          // Springy while the content changes; instant while the person drags an edge.
          transition: menuSize ? "none" : "height .5s cubic-bezier(.34, 1.56, .64, 1)",
          maxHeight: "calc(100vh - 80px)" }}>
          {glass ? <MenuGlass /> : <AudioSpectrumSurface maxHeight={96} />}
          <div className="lb-start-layout relative flex flex-col" style={{ height: menuHeight > 0 ? "100%" : undefined }}>
          <SystemMenuBody onNeed={setNeed} availableHeight={availableHeight} menuWidth={dimensions.startWidth} onClose={() => setOpen(false)} onChoosePhoto={() => photoInput.current?.click()} />
          {settings?.startSystemItems && !dimensions.beside && (
            <div className="mt-3 grid max-h-[min(180px,30vh)] grid-cols-2 gap-1 overflow-y-auto">
              {systemItems.map((item) => <button key={item.id} className="lb-row lb-focus rounded-lg border-none bg-transparent px-2 py-1.5 text-start text-[12px]"
                onClick={() => { setOpen(false); item.onSelect?.(); }}>{item.label}</button>)}
            </div>
          )}
          </div>
          <StartMenuResizeHandles edge={position} maxWidth={maxStartWidth} height={menuHeight} label={t("start.resize")}
            onChange={setMenuSize} onCommit={saveMenuSize} onCancel={() => setMenuSize(null)} />
        </div>
        </div>
      </Popover>}
    </>
  );
}
