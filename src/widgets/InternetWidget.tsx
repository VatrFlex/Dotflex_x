// « Internet »: connection state and speed on the bar; click for the last minute's statistics.

import { EthernetPort, Globe, Wifi, WifiOff } from "lucide-react";
import { useCallback, useRef, useState, type CSSProperties } from "react";
import { Popover, Sparkline, WidgetCard } from "../components/ui";
import { useI18n } from "../i18n";
import { formatBytesPerSecond } from "../lib/format";
import { usePolled, usePreview, useTelemetry } from "../lib/hooks";
import { ipc } from "../lib/ipc";
import type { WidgetProps } from "../types/dotflex";

const EN = {
  online: "Connected", limited: "No internet access", offline: "Not connected", down: "Download", up: "Upload",
  peak: "Peak", average: "Average", ping: "Response time", noPing: "No answer", ms: "ms",
  total: "Traffic counted by the adapter", minute: "Last minute",
};
const RU: typeof EN = {
  online: "Подключено", limited: "Нет доступа к интернету", offline: "Нет подключения", down: "Загрузка", up: "Отдача",
  peak: "Пик", average: "Среднее", ping: "Отклик", noPing: "Нет ответа", ms: "мс",
  total: "Трафик по счётчику адаптера", minute: "За последнюю минуту",
};

function bytes(n: number): string {
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(units.length - 1, Math.floor(Math.log2(Math.max(n, 1)) / 10));
  return `${(n / 1024 ** i).toFixed(i < 2 ? 0 : 1)} ${units[i]}`;
}

export function InternetWidget({ span }: WidgetProps) {
  const { lang } = useI18n();
  const text = lang === "ru" ? RU : EN;
  const preview = usePreview();
  const [open, setOpen] = useState(false);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const history = useTelemetry();
  const last = history[history.length - 1];
  // A ping only while the card is open; the tile just asks Windows whether there is internet.
  const load = useCallback(() => ipc.internetStats(open), [open]);
  const [stats] = usePolled(load, 3000, !preview);

  const offline = last?.networkType === "disconnected";
  const limited = !offline && stats?.online === false;
  const state = offline ? text.offline : limited ? text.limited : text.online;
  const color = offline ? "var(--lb-red)" : limited ? "var(--lb-amber)" : "var(--lb-green)";
  const Icon = offline ? WifiOff : last?.networkType === "ethernet" ? EthernetPort : last?.networkType === "wifi" ? Wifi : Globe;

  // Samples older than a minute are from before the sampler last parked.
  const recent = history.filter((s) => s.ts > (last?.ts ?? 0) - 60_000);
  const rows = [
    { label: text.down, values: recent.map((s) => s.netDownBps), color: "var(--lb-accent)" },
    { label: text.up, values: recent.map((s) => s.netUpBps), color: "var(--lb-purple)" },
  ];
  const down = formatBytesPerSecond(last?.netDownBps ?? 0);

  return (
    <>
      <WidgetCard span={span} cardRef={cardRef} fit="value" title={`${state}${last?.networkAdapter ? ` · ${last.networkAdapter}` : ""}`}
        onClick={preview ? undefined : () => setOpen((o) => !o)} keyboardAccessible={!preview} className="lb-focus cursor-pointer">
        <div className="dfx-net" data-state={offline ? "off" : limited ? "limited" : "on"} style={{ "--net": color } as CSSProperties}>
          <span className="dfx-net-orb"><Icon size={15} strokeWidth={2.4} /></span>
          {span !== "1x1" && (offline ? <span className="truncate font-semibold">{text.offline}</span> : (
            <span className="dfx-net-speeds tabular-nums">
              <span><i style={{ color: "var(--lb-accent)" }}>▼</i> {down}</span>
              <span><i style={{ color: "var(--lb-purple)" }}>▲</i> {formatBytesPerSecond(last?.netUpBps ?? 0)}</span>
            </span>
          ))}
          {span !== "1x1" && !offline && <span className="dfx-net-wave" aria-hidden><Sparkline values={rows[0].values} width={140} height={26} color="var(--lb-accent)" /></span>}
        </div>
      </WidgetCard>
      <Popover anchor={cardRef} open={open} onClose={() => setOpen(false)} width={320} testId="internet-flyout">
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2.5">
            <Icon size={22} className="shrink-0" style={{ color }} />
            <div className="min-w-0 leading-tight">
              <div className="truncate text-[14px] font-semibold">{state}</div>
              {last?.networkAdapter && <div className="truncate text-[11.5px] lb-muted">{last.networkAdapter}</div>}
            </div>
            <div className="ms-auto shrink-0 text-end leading-tight">
              <div className="font-semibold tabular-nums">{stats?.pingMs != null ? `${stats.pingMs} ${text.ms}` : stats ? text.noPing : "…"}</div>
              <div className="text-[11px] lb-muted">{text.ping}</div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {rows.map((r) => (
              <div key={r.label} className="dfx-net-tile" style={{ "--net": r.color } as CSSProperties}>
                <div className="text-[11.5px] lb-muted">{r.label}</div>
                <div className="truncate text-[17px] font-bold tabular-nums" style={{ color: r.color }}>{formatBytesPerSecond(r.values[r.values.length - 1] ?? 0)}</div>
                <Sparkline values={r.values} width={124} height={44} color={r.color} />
                <div className="text-[10.5px] tabular-nums lb-muted">{text.peak}: {formatBytesPerSecond(Math.max(0, ...r.values))}</div>
                <div className="text-[10.5px] tabular-nums lb-muted">{text.average}: {formatBytesPerSecond(r.values.reduce((a, b) => a + b, 0) / Math.max(1, r.values.length))}</div>
              </div>
            ))}
          </div>
          <div className="text-[11.5px]">
            <div className="lb-muted">{text.total}</div>
            <div className="font-semibold tabular-nums">↓ {bytes(stats?.rxBytes ?? 0)}   ↑ {bytes(stats?.txBytes ?? 0)}</div>
          </div>
          <div className="text-[10.5px] lb-muted">{text.minute}</div>
        </div>
      </Popover>
    </>
  );
}
