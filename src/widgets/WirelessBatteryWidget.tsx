import { BatteryCharging, Bluetooth, Mouse, Keyboard, Gamepad2, Headphones, Smartphone, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { Popover, WidgetCard } from "../components/ui";
import { errorMessage, ipc } from "../lib/ipc";
import { useI18n } from "../i18n";
import { usePreview } from "../lib/hooks";
import type { WirelessDeviceBattery, WidgetProps } from "../types/dotflex";

const kindIcons = { mouse: Mouse, headset: Headphones, keyboard: Keyboard, controller: Gamepad2, phone: Smartphone };
type Kind = "headset" | "mouse" | "keyboard";

/** Small device icon over a thin charge bar: green, amber, red; it blinks when low, shimmers while charging. */
function Gauge({ device, kind, size }: { device?: WirelessDeviceBattery; kind: string; size: number }) {
  const Icon = kindIcons[kind as keyof typeof kindIcons] ?? Bluetooth;
  const percent = device && device.percent >= 0 ? device.percent : 0;
  const color = !device || device.percent < 0 ? "var(--lb-muted)" : percent <= 20 ? "var(--lb-red)" : percent <= 45 ? "#f5b526" : "var(--lb-green)";
  const state = device?.charging ? "charging" : device && device.percent >= 0 && percent <= 20 ? "low" : undefined;
  return (
    <span className="lb-gauge" data-state={state} style={{ "--c": color } as CSSProperties}>
      <Icon size={size} strokeWidth={2} />
      <span className="lb-gauge-bar" style={{ width: size }}><i style={{ width: `${percent}%` }} /></span>
    </span>
  );
}

const amount = (d?: WirelessDeviceBattery) => (!d ? "–" : d.percent < 0 ? d.level || "–" : d.percent + "%");

function BatteryTile({ span, preview: previewProp, only }: WidgetProps & { only?: Kind }) {
  const i18n = useI18n();
  const { t } = i18n;
  const preview = usePreview() || !!previewProp;
  const name = only ? i18n.td(`widget.device-battery-${only}.name`, only) : i18n.td("widget.device-battery.name", "Wireless device batteries");
  const anchor = useRef<HTMLDivElement | null>(null);
  const [all, setDevices] = useState<WirelessDeviceBattery[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const refresh = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try { setDevices(await ipc.wirelessDeviceBatteries()); setError(null); }
    catch (e) { setError(errorMessage(e)); }
    finally { inFlight.current = false; setBusy(false); }
  }, []);
  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 30_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const devices = only ? all.filter((d) => d.kind === only) : all;
  // Connected devices first, so the tile shows the one in use.
  const sorted = [...devices].sort((a, b) => Number(b.connected) - Number(a.connected));
  const shown = sorted.slice(0, only || span === "1x1" ? 1 : 3);
  return <>
    <WidgetCard span={span} fit="value" cardRef={anchor} title={error ?? (shown[0] ? `${shown[0].name} · ${amount(shown[0])}` : name)}
      className="lb-focus cursor-pointer gap-1.5" onClick={() => !preview && setOpen((v) => !v)} keyboardAccessible={!preview}>
      {(shown.length ? shown : [undefined]).map((d) => (
        <span key={d?.key ?? "none"} className="flex items-center gap-1">
          <Gauge device={d} kind={d?.kind ?? only ?? "headset"} size={15} />
          <span className="text-[11px] font-semibold tabular-nums">{amount(d)}</span>
        </span>
      ))}
    </WidgetCard>
    <Popover anchor={anchor} open={open} onClose={() => setOpen(false)} width={280} testId="wireless-battery-list">
      <div className="mb-2 flex items-center gap-2 text-[13px] font-semibold"><Bluetooth size={15} style={{ color: "var(--lb-accent)" }} />{name}
        <button className="lb-icon-btn lb-focus ms-auto h-7 w-7" onClick={() => void refresh()} title={t("settings.refreshNow")}><RefreshCw size={13} className={busy ? "animate-spin" : ""} /></button>
      </div>
      {error && <div className="lb-muted py-2 text-[11px]">{error}</div>}
      {!error && devices.length === 0 && <div className="lb-muted py-2 text-[11px]">{busy ? "…" : i18n.td("widget.device-battery.empty", "No wireless devices found")}</div>}
      <div className="flex flex-col gap-1">
        {sorted.map((device) => (
          <div key={device.key} className="lb-device-row lb-row flex items-center gap-2.5 px-2 py-1.5">
            <Gauge device={device} kind={device.kind} size={20} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[11.5px] font-medium">{device.name}</div>
              <div className="truncate text-[10px] lb-muted">{device.detail || device.via || (device.connected ? i18n.td("widget.device-battery.connected", "Connected") : i18n.td("widget.device-battery.disconnected", "Disconnected"))}</div>
            </div>
            <div className="flex items-center gap-1 text-[13px] font-bold tabular-nums">{device.charging && <BatteryCharging size={13} style={{ color: "var(--lb-accent)" }} />}{amount(device)}</div>
          </div>
        ))}
      </div>
    </Popover>
  </>;
}

export const WirelessBatteryWidget = (p: WidgetProps) => <BatteryTile {...p} />;
export const HeadsetBatteryWidget = (p: WidgetProps) => <BatteryTile {...p} only="headset" />;
export const MouseBatteryWidget = (p: WidgetProps) => <BatteryTile {...p} only="mouse" />;
export const KeyboardBatteryWidget = (p: WidgetProps) => <BatteryTile {...p} only="keyboard" />;
