// Single source of truth for every widget: metadata, allowed spans, category and component.

import {
  AppWindow,
  BatteryFull,
  Clock,
  Gauge,
  Keyboard,
  Mouse,
  Headphones,
  Music,
  Search,
  Volume2,
  ChevronUp,
  Globe,
  Images,
  Inbox,
} from "lucide-react";
import type { I18n } from "../i18n";
import { smartFilter } from "../lib/smartSearch";
import type { Capability, LayoutItem, Span, WidgetCategory, WidgetDefinition } from "../types/dotflex";
import { InternetWidget } from "./InternetWidget";
import { MediaController } from "./MediaController";
import { PinnedRunningApps } from "./PinnedRunningApps";
import { BatteryWidget, CpuWidget, KeyboardLayoutWidget } from "./SystemWidgets";
import { ClockWidget } from "./UtilityWidgets";
import { SearchWidget } from "./SearchWidget";
import { VolumeWidget } from "./VolumeWidget";
import { HiddenTrayButton } from "./HiddenTrayButton";
import { MediaFrameWidget } from "./MediaFrameWidget";
import { ShelfWidget } from "./WorkspaceWidgets";
import { HeadsetBatteryWidget, KeyboardBatteryWidget, MouseBatteryWidget, WirelessBatteryWidget } from "./WirelessBatteryWidget";

const S1: Span[] = ["1x1"];
const S12: Span[] = ["1x1", "2x1"];
const S123: Span[] = ["1x1", "2x1", "3x1"];

/** What each module reads or changes (Settings › Modules badges). Absent = local display only. */
const CAPABILITIES: Record<string, Capability[]> = {
  apps: ["system:windows", "fs:read"],
  "media-frame": ["fs:appdata"],
  media: ["system:audio"],
  battery: ["system:power"],
  "device-battery-headset": ["system:power"],
  "device-battery-mouse": ["system:power"],
  "device-battery-keyboard": ["system:power"],
  "hidden-tray": ["system:windows"],
  volume: ["system:audio"],
  search: ["system:windows", "fs:read", "clipboard:read", "system:power"],
  shelf: ["fs:read", "fs:appdata"],
};

const BASE_WIDGETS: Omit<WidgetDefinition, "capabilities">[] = [
  { id: "apps", name: "Pinned & Running Apps", description: "Taskbar pins and open windows with focus dots", category: "Apps", sizes: ["auto"], defaultSize: "auto", icon: AppWindow, keywords: ["taskbar", "windows", "launcher", "pinned"], component: PinnedRunningApps },


  { id: "media-frame", name: "Image Frame", description: "Your images/GIF in the bar frame", category: "Media", sizes: ["auto"], defaultSize: "auto", icon: Images, keywords: ["gif", "image", "photo", "webp", "aio", "cadre", "picture", "loop"], component: MediaFrameWidget },
  { id: "media", name: "Now Playing", description: "Album art and playback controls for any app", category: "Media", sizes: S123, defaultSize: "2x1", icon: Music, keywords: ["music", "spotify", "smtc", "player"], component: MediaController },





  { id: "cpu", name: "CPU", description: "Processor load sparkline", category: "System", sizes: S123, defaultSize: "1x1", icon: Gauge, keywords: ["processor", "load"], component: CpuWidget },
  { id: "battery", name: "Battery", description: "Charge level and charging state", category: "System", sizes: S12, defaultSize: "1x1", icon: BatteryFull, keywords: ["power", "charge"], component: BatteryWidget },
  { id: "device-battery", name: "Wireless device batteries", description: "Battery levels of connected wireless devices", category: "System", sizes: S12, defaultSize: "1x1", icon: BatteryFull, keywords: ["bluetooth", "mouse", "headphones", "keyboard", "controller", "wireless"], component: WirelessBatteryWidget },
  { id: "device-battery-headset", name: "Headphones battery", description: "Charge of this device alone", category: "System", sizes: S12, defaultSize: "1x1", icon: Headphones, keywords: ["battery", "headset"], component: HeadsetBatteryWidget },
  { id: "device-battery-mouse", name: "Mouse battery", description: "Charge of this device alone", category: "System", sizes: S12, defaultSize: "1x1", icon: Mouse, keywords: ["battery", "mouse"], component: MouseBatteryWidget },
  { id: "device-battery-keyboard", name: "Keyboard battery", description: "Charge of this device alone", category: "System", sizes: S12, defaultSize: "1x1", icon: Keyboard, keywords: ["battery", "keyboard"], component: KeyboardBatteryWidget },
  { id: "hidden-tray", name: "Hidden Icons", description: "The ^ chevron: background tray apps (Riot, Discord, AMD…) in a popup", category: "System", sizes: ["auto"], defaultSize: "auto", icon: ChevronUp, keywords: ["tray", "notification area", "systray", "background", "icônes cachées", "zone de notification", "riot", "discord"], component: HiddenTrayButton },
  { id: "volume", name: "Volume", description: "System volume, mute and output device", category: "System", sizes: S12, defaultSize: "1x1", icon: Volume2, keywords: ["sound", "audio", "speaker", "mute", "son", "haut-parleur", "sourdine"], component: VolumeWidget },
  { id: "keyboard", name: "Keyboard Layout", description: "Active input language (ENG / FRA)", category: "System", sizes: S1, defaultSize: "1x1", icon: Keyboard, keywords: ["language", "input", "ime"], component: KeyboardLayoutWidget },

  { id: "internet", name: "Internet", description: "Connection status, speed and statistics", category: "System", sizes: S12, defaultSize: "1x1", icon: Globe, keywords: ["network", "wifi", "ethernet", "speed", "ping", "интернет", "сеть"], component: InternetWidget },
  { id: "clock", name: "Clock", description: "Local time and date", category: "Utilities", sizes: S12, defaultSize: "1x1", icon: Clock, keywords: ["time", "date"], component: ClockWidget },
  { id: "search", name: "Search", description: "Search and launch installed apps, or open a URL", category: "Utilities", sizes: S123, defaultSize: "2x1", icon: Search, keywords: ["launcher", "start", "find"], component: SearchWidget },
  { id: "shelf", name: "File Shelf", description: "Drop files on it to keep them at hand, copy them out to paste anywhere", category: "Productivity", sizes: S12, defaultSize: "1x1", icon: Inbox, keywords: ["étagère", "drop", "glisser", "files", "fichiers", "yoink", "dropover"], component: ShelfWidget },
];

export const WIDGETS: WidgetDefinition[] = BASE_WIDGETS.map((w) => ({ ...w, capabilities: CAPABILITIES[w.id] ?? [] }));

export const CATEGORIES: WidgetCategory[] = ["Apps", "Media", "Productivity", "System", "Utilities"];

const BY_ID = new Map(WIDGETS.map((w) => [w.id, w]));

export function getWidget(id: string): WidgetDefinition | undefined {
  return BY_ID.get(id);
}

/** Localized display name; the registry's English `name` is the fallback. */
export function widgetName(def: WidgetDefinition, i18n: I18n): string {
  return i18n.td(`widget.${def.id}.name`, def.name);
}

export function widgetDescription(def: WidgetDefinition, i18n: I18n): string {
  return i18n.td(`widget.${def.id}.desc`, def.description);
}

export function categoryLabel(category: WidgetCategory | "All", i18n: I18n): string {
  return i18n.td(`category.${category}`, category);
}

/** Case- and accent-insensitive ("meteo" finds "Météo"). */
/** Matches the localized name / description / category as well as the English ones and keywords. */
export function searchWidgets(query: string, category: WidgetCategory | "All", i18n: I18n, disabled: readonly string[] = []): WidgetDefinition[] {
  const inCategory = WIDGETS.filter((w) => (category === "All" || w.category === category) && !disabled.includes(w.id));
  if (!query.trim()) return inCategory;
  // Synonyms, typos, any word order (lib/smartSearch); English names / keywords always searchable too.
  return smartFilter(inCategory, query, (w) => [widgetName(w, i18n), widgetDescription(w, i18n), categoryLabel(w.category, i18n), w.name, w.description, w.category, ...w.keywords]);
}

export function newInstance(widgetId: string, span?: Span): LayoutItem {
  const def = getWidget(widgetId);
  return {
    instanceId: `${widgetId}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    widgetId,
    span: span && def?.sizes.includes(span) ? span : def?.defaultSize ?? "1x1",
  };
}

export const DEFAULT_LAYOUT: LayoutItem[] = [
  { instanceId: "apps-default", widgetId: "apps", span: "auto" },
  { instanceId: "search-default", widgetId: "search", span: "2x1" },
  { instanceId: "media-default", widgetId: "media", span: "2x1" },
  { instanceId: "cpu-default", widgetId: "cpu", span: "1x1" },
  { instanceId: "volume-default", widgetId: "volume", span: "1x1" },
  { instanceId: "hidden-tray-default", widgetId: "hidden-tray", span: "auto" },
  { instanceId: "keyboard-default", widgetId: "keyboard", span: "1x1" },
  { instanceId: "clock-default", widgetId: "clock", span: "1x1" },
];

/** Drop unknown widgets / invalid spans from a stored layout. */
export function sanitizeLayout(items: LayoutItem[] | null | undefined): LayoutItem[] {
  if (!Array.isArray(items)) return DEFAULT_LAYOUT;
  const seen = new Set<string>();
  const out: LayoutItem[] = [];
  for (const item of items) {
    const def = item && getWidget(item.widgetId);
    if (!def || !item.instanceId || seen.has(item.instanceId)) continue;
    seen.add(item.instanceId);
    out.push({ ...item, span: def.sizes.includes(item.span) ? item.span : def.defaultSize });
  }
  return out;
}
