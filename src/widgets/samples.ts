import type { MediaState, TelemetrySample } from "../types/dotflex";

export const SAMPLE_MEDIA: MediaState = {
  available: true,
  title: "Midnight City",
  artist: "M83",
  album: "Hurry Up, We're Dreaming",
  status: "Playing",
  sourceApp: "Liner.exe",
  isLiner: true,
  thumbnail: null,
  canNext: true,
  canPrevious: true,
  durationMs: 244_000,
  positionMs: 97_000,
  positionAt: Date.now(),
  canSeek: true,
};

export function sampleTelemetry(): TelemetrySample[] {
  const now = Date.now();
  return Array.from({ length: 40 }, (_, i) => ({
    ts: now - (40 - i) * 1000,
    cpuPercent: 22 + 14 * Math.sin(i / 4) + 6 * Math.sin(i * 1.3),
    ramUsedGb: 11.2 + Math.sin(i / 9) * 0.4,
    ramTotalGb: 32,
    ramPercent: 35 + Math.sin(i / 9) * 1.2,
    cpuTempC: 54 + 5 * Math.sin(i / 6),
    netUpBps: 40_000 + 30_000 * Math.abs(Math.sin(i / 3)),
    netDownBps: 900_000 + 700_000 * Math.abs(Math.sin(i / 5)),
    hasBattery: true,
    batteryPercent: 81,
    charging: false,
    diskFreeGb: 1281,
    diskTotalGb: 1863,
    keyboardLayout: "ENG",
    capsLock: false,
    radios: { wifi: true, bluetooth: true, hotspot: false },
    networkType: "wifi" as const,
    networkAdapter: "Wi-Fi",
    gpuPercent: 18 + 12 * Math.abs(Math.sin(i / 5)),
    vramUsedGb: 3.1 + Math.sin(i / 8) * 0.3,
    vramTotalGb: 8,
  }));
}
