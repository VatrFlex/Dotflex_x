import { ipc } from "./ipc";

type Pulse = { peak: number };
const subscribers = new Map<(pulse: Pulse) => void, number>();
let running = false;

async function poll() {
  if (running) return;
  running = true;
  while (subscribers.size) {
    let peak = 0;
    try { peak = await ipc.audioPeak(); } catch { /* audio is unavailable in browser preview */ }
    for (const listener of subscribers.keys()) listener({ peak });
    const interval = Math.min(...subscribers.values());
    await new Promise((resolve) => window.setTimeout(resolve, interval));
  }
  running = false;
}

export function subscribePulse(listener: (pulse: Pulse) => void, eco = false): () => void {
  subscribers.set(listener, eco ? 100 : 40);
  void poll();
  return () => { subscribers.delete(listener); };
}

/** Fast attack and eased release keep the bars alive between quiet audio samples. */
export function envelope(level: number, peak: number): number {
  const target = Math.min(1, Math.sqrt(Math.max(0, peak)) * 1.25);
  const next = level + (target - level) * (target > level ? 0.7 : 0.18);
  return next < 0.005 ? 0 : next;
}
