// Which service the track comes from. Desktop players are known by their Windows app id; in a browser
// only the window titles tell, so this is a best guess. Badges are a colour and letters, not logos.
import { useEffect, useState } from "react";
import { AppIcon } from "../components/AppIcon";
import { ipc } from "../lib/ipc";
import type { MediaState } from "../types/dotflex";

interface Platform { name: string; mark: string; color: string; match: RegExp }

const PLATFORMS: Platform[] = [
  { name: "YouTube Music", mark: "YM", color: "#d81b43", match: /youtube ?music/i },
  { name: "YouTube", mark: "YT", color: "#e02424", match: /youtube/i },
  { name: "Spotify", mark: "Sp", color: "#149c47", match: /spotify/i },
  { name: "Яндекс Музыка", mark: "Я", color: "#b88a00", match: /яндекс.?музыка|yandex.?music/i },
  { name: "SoundCloud", mark: "SC", color: "#e8640a", match: /soundcloud/i },
  { name: "VK Музыка", mark: "VK", color: "#1668d8", match: /вконтакте|vk ?музыка|vk ?music|\bvk\b/i },
  { name: "Apple Music", mark: "AM", color: "#c2305a", match: /apple ?music/i },
  { name: "Deezer", mark: "Dz", color: "#8a32d6", match: /deezer/i },
  { name: "Twitch", mark: "Tw", color: "#7b3fe0", match: /twitch/i },
  { name: "Rutube", mark: "Ru", color: "#14305c", match: /rutube/i },
];

const BROWSER = /chrome|msedge|firefox|opera|brave|vivaldi|browser|308046B0AF4A39CB/i;

export function platformFromTitles(media: Pick<MediaState, "title" | "artist" | "sourceApp">, titles: string[]): Platform | null {
  if (!BROWSER.test(media.sourceApp)) return PLATFORMS.find((p) => p.match.test(media.sourceApp)) ?? null;
  const track = media.title.toLowerCase();
  const found = (list: string[]) => PLATFORMS.filter((p) => list.some((title) => p.match.test(title)));
  const own = found(titles.filter((title) => track && title.toLowerCase().includes(track)));
  if (own.length) return own[0];
  if (/ - topic$/i.test(media.artist)) return PLATFORMS[1];
  // The player sits in a tab whose title does not name the track: trust a single candidate only.
  const any = found(titles);
  return any.length === 1 ? any[0] : null;
}

export function PlatformBadge({ media, size = 14, withName = false }: { media: MediaState; size?: number; withName?: boolean }) {
  const [platform, setPlatform] = useState<Platform | null>(null);
  const [iconKey, setIconKey] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    setPlatform(platformFromTitles(media, []));
    void ipc.listApps().then((apps) => {
      if (!alive) return;
      const titles = apps.flatMap((a) => a.windows.map((w) => w.title));
      setPlatform(platformFromTitles(media, titles));
      const source = media.sourceApp.toLowerCase();
      setIconKey(apps.find((a) => a.exePath && source.includes(a.exePath.split("\\").pop()!.toLowerCase().replace(/\.exe$/, "")))?.iconKey ?? null);
    }).catch(() => undefined);
    return () => { alive = false; };
  }, [media.sourceApp, media.title, media.artist]);

  if (!platform) return iconKey ? <AppIcon iconKey={iconKey} size={size} /> : null;
  return (
    <span key={platform.name} className="lb-platform" title={platform.name}>
      <i style={{ width: size, height: size, fontSize: size * 0.52, background: platform.color }}>{platform.mark}</i>
      {withName && <span>{platform.name}</span>}
    </span>
  );
}
