// Settings: a floating frosted sidebar (search + grouped navigation) next to a dark bento canvas.
// Appearance (themes, Clair ↔ Givré, radius / refraction dials), dock & taskbar, widgets (weather,
// prayer times, clocks), accounts / API keys (DPAPI-encrypted), calendar feeds, integrations,
// automations and advanced. With « Ambiance Musique » on, the window takes the playing cover's
// colours like the dock does.

import { SpaceHelmet } from "./SpaceHelmet";
import { StartSoundGlyph } from "./StartSoundGlyph";
import { DotflexFace } from "./DotflexFace";
import {
  Volume2,
  ChevronDown,
  ChevronRight,
  FolderOpen,
  MonitorCog,
  Palette as AppearanceIcon,
  Shield,
  Eye,
  MonitorPlay,
  Palette as ColorIcon,
  HardDrive,
  Keyboard,
  RotateCcw,
  PanelTop,
  Bug,
  Check,
  LayoutGrid,
  Monitor,
  Palette,
  Power,
  Puzzle,
  RefreshCw,
  Search,
  Settings2,
  SlidersHorizontal,
  Download,
  Upload,
  X,
  type LucideIcon,
} from "lucide-react";
import { getVersion } from "@tauri-apps/api/app";
import { availableMonitors, primaryMonitor } from "@tauri-apps/api/window";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { LiquidGlassToggle } from "./LiquidGlassToggle";
import { PanelBackdrop, type BackdropState } from "./PanelBackdrop";
import { LANGUAGES, useI18n, type TranslationKey } from "../i18n";
import { TRANSLATIONS } from "../i18n/translations";
import { smartFilter } from "../lib/smartSearch";
import { CATEGORIES, WIDGETS, categoryLabel, getWidget, newInstance, sanitizeLayout, searchWidgets, widgetDescription, widgetName } from "../widgets/WidgetRegistry";
import { STARTER_RECIPES, applyRecipeSettings, parseRecipe, recipeFrom, type Recipe } from "../lib/recipes";
import { DEFAULT_FROST_LEVEL, SIZE_ORDER, SIZES, THEMES, THEME_ORDER } from "../engine/ThemeEngine";
import { patchSettings, useSettings } from "../lib/hooks";
import { formatPercent } from "../lib/format";
import { errorMessage, ipc, subscribe } from "../lib/ipc";
import { START_FOLDERS, DEFAULT_START_FOLDERS } from "../lib/startFolders";
import { APP_VOLUME_STEPS } from "../lib/dockApps";
import type { Capability, Language, Settings, TaskbarMode } from "../types/dotflex";

type Tab = "general" | "appearance" | "widgets" | "modules" | "advanced";

const NAV: Array<{ group: TranslationKey; items: Array<{ id: Tab; label: TranslationKey; icon: LucideIcon }> }> = [
  { group: "settings.group.general", items: [{ id: "general", label: "settings.tab.general", icon: Settings2 }] },
  { group: "settings.group.appearance", items: [{ id: "appearance", label: "settings.tab.appearance", icon: Palette }] },
  {
    group: "settings.group.widgets",
    items: [
      { id: "widgets", label: "settings.tab.widgets", icon: LayoutGrid },
      { id: "modules", label: "settings.tab.modules", icon: Puzzle },
    ],
  },
  {
    group: "settings.group.system",
    items: [
      { id: "advanced", label: "settings.tab.advanced", icon: SlidersHorizontal },
    ],
  },
];
const TABS = NAV.flatMap((g) => g.items);

/** Every setting the sidebar search can jump to (its row is found by its label, `data-setting`). */
const SETTING_INDEX: Array<{ tab: Tab; label: TranslationKey; hint?: TranslationKey }> = [
  { tab: "general", label: "settings.position" },
  { tab: "general", label: "settings.startFolders" },
  { tab: "general", label: "settings.startMenuPosition" },
  { tab: "general", label: "settings.startSystemItems" },
  { tab: "general", label: "settings.visibility", hint: "settings.autoHideDockHint" },
  { tab: "general", label: "settings.windowOverlap", hint: "settings.windowOverlapHint" },
  { tab: "general", label: "settings.barStyle", hint: "settings.barStyleHint" },
  { tab: "general", label: "settings.dockOffset", hint: "settings.dockOffsetHint" },
  { tab: "general", label: "settings.allMonitors", hint: "settings.allMonitorsHint" },
  { tab: "general", label: "settings.hideFullscreen", hint: "settings.hideFullscreenHint" },
  { tab: "general", label: "settings.launchAtLogin" },
  { tab: "general", label: "settings.ecoMode", hint: "settings.ecoModeHint" },
  { tab: "general", label: "settings.winKeyMenu", hint: "settings.winKeyMenuHint" },
  { tab: "widgets", label: "settings.addWidgets", hint: "settings.addWidgetsDesc" },
  { tab: "general", label: "settings.language" },
  { tab: "general", label: "settings.timeFormat", hint: "settings.timeFormatHint" },
  { tab: "appearance", label: "settings.surface" },
  { tab: "appearance", label: "settings.frost" },
  { tab: "appearance", label: "settings.radius" },
  { tab: "appearance", label: "sysmenu.clear", hint: "settings.clearHint" },
  { tab: "appearance", label: "settings.dockHeight" },
  { tab: "appearance", label: "settings.accent" },
  { tab: "widgets", label: "settings.units" },
  { tab: "widgets", label: "settings.appsScope", hint: "settings.appsScopeHint" },
  { tab: "widgets", label: "settings.appsMax", hint: "settings.appsMaxHint" },
  { tab: "widgets", label: "settings.appVolumeStep", hint: "settings.appVolumeStepHint" },
  { tab: "modules", label: "recipes.title", hint: "recipes.desc" },
  { tab: "modules", label: "modules.title", hint: "modules.desc" },
  { tab: "advanced", label: "settings.setupGuide", hint: "settings.setupGuideHint" },
  { tab: "advanced", label: "settings.storage", hint: "settings.storageHint" },
  { tab: "advanced", label: "settings.glassCapture", hint: "settings.glassCaptureHint" },
  { tab: "advanced", label: "settings.restoreNow", hint: "settings.restoreNowHint" },
  { tab: "advanced", label: "settings.restoreQuit" },
];
/** Current language + English, so either finds a setting. */
const both = (t: (k: TranslationKey) => string, key: TranslationKey) => [t(key), TRANSLATIONS.en[key]];

const ROW_ICONS: Array<[TranslationKey, LucideIcon]> = [
  ["settings.position", PanelTop], ["settings.startMenuPosition", LayoutGrid],
  ["settings.visibility", Eye], ["settings.screen", Monitor], ["settings.allMonitors", MonitorCog],
  ["settings.accent", ColorIcon], ["settings.dockHeight", MonitorPlay],
  ["settings.winKeyMenu", Keyboard],
  ["settings.launchAtLogin", Power], ["settings.storage", HardDrive],
  ["settings.restoreNow", RotateCcw], ["settings.setupGuide", Bug], ["sysmenu.clear", PanelTop],
];

/** Dark obsidian tokens: the canvas stays dark whatever the dock theme is. */
/** Settings switches: the gel variant of the Liquid Glass toggle. */
function Toggle(props: Omit<Parameters<typeof LiquidGlassToggle>[0], "variant">) {
  return <LiquidGlassToggle {...props} variant="gel" />;
}

// ---------------------------------------------------------------- form primitives

/** Bento card: molded glass (24 px radius, thick specular rim, `.lgs-glass`), a glass orb top-right. Rows sit on hairlines. */
function Section(props: { title: string; description?: string; children?: ReactNode; span?: 1 | 2; aside?: ReactNode; icon?: LucideIcon }) {
  const [expanded, setExpanded] = useState(true);
  const collapsible = props.children != null;
  const sectionRef = useRef<HTMLElement>(null);
  const Icon = props.icon ?? SlidersHorizontal;
  useEffect(() => {
    const section = sectionRef.current;
    const reveal = () => setExpanded(true);
    section?.addEventListener("reveal-settings-section", reveal);
    return () => section?.removeEventListener("reveal-settings-section", reveal);
  }, []);
  return (
    <section
      ref={sectionRef}
      data-settings-section
      data-setting={props.title}
      className="lgs-glass flex min-w-0 flex-col rounded-[20px] p-3.5"
      style={{ gridColumn: "1 / -1" }}
    >
      <div className="mb-1 flex items-start gap-2">
        {collapsible ? <button type="button" className="lb-focus flex min-w-0 flex-1 items-start gap-2.5 border-none bg-transparent p-0 text-start"
          aria-expanded={expanded} onClick={() => setExpanded((v) => !v)}>
          <Icon size={17} className="mt-0.5 shrink-0 lb-muted" />
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-semibold">{props.title}</span>
            {props.description && <span className="mt-0.5 block text-[11.5px] lb-muted">{props.description}</span>}
          </span>
          {expanded ? <ChevronDown size={16} className="shrink-0 lb-muted" /> : <ChevronRight size={16} className="rtl-flip shrink-0 lb-muted" />}
        </button> : <div className="flex min-w-0 flex-1 items-start gap-2.5">
          <Icon size={17} className="mt-0.5 shrink-0 lb-muted" />
          <span className="min-w-0 flex-1"><span className="block text-[13px] font-semibold">{props.title}</span>
            {props.description && <span className="mt-0.5 block text-[11.5px] lb-muted">{props.description}</span>}</span>
        </div>}
        {props.aside}
      </div>
      <div className="flex flex-col gap-1.5" style={{ display: expanded ? undefined : "none" }}>{props.children}</div>
    </section>
  );
}

function Bento({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-3">{children}</div>;
}


function Row(props: { label: string; hint?: string; children: ReactNode; icon?: LucideIcon }) {
  const { t } = useI18n();
  const Icon = props.icon ?? ROW_ICONS.find(([key]) => t(key) === props.label)?.[1] ?? SlidersHorizontal;
  return (
    <div data-setting={props.label} className="flex items-center gap-4 border-0 border-t border-solid py-2.5 first:border-t-0" style={{ borderColor: "var(--g-hair)" }}>
      <Icon size={15} className="shrink-0 lb-muted" aria-hidden />
      <div className="min-w-0 flex-1">
        <div className="text-[12.5px]" style={{ overflowWrap: "anywhere" }}>{props.label}</div>
        {props.hint && <div className="text-[11px] lb-muted">{props.hint}</div>}
      </div>
      <div className="flex shrink-0 items-center gap-2">{props.children}</div>
    </div>
  );
}

function Segmented<T extends string>(props: { value: T; options: Array<{ value: T; label: string }>; onChange: (v: T) => void }) {
  return (
    <div className="lgs-seg flex w-fit max-w-full flex-wrap self-start rounded-full p-[3px]" role="radiogroup">
      {props.options.map((o) => {
        const active = props.value === o.value;
        return (
          <button
            key={o.value}
            role="radio"
            aria-checked={active}
            className="lb-focus whitespace-nowrap rounded-full border-none px-3 py-1 text-[12px]"
            style={{ fontWeight: active ? 600 : 450, color: active ? "var(--lb-text)" : "var(--lb-muted)" }}
            onClick={() => props.onChange(o.value)}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

const update = (mutate: (s: Settings) => Settings) => void patchSettings(mutate);


/** « Distance du bord »: saved on release only, each value moves the dock windows (and a reserved work area). */
function DockOffset({ value }: { value: number }) {
  const { t } = useI18n();
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const commit = () => draft !== value && update((x) => ({ ...x, dockOffset: draft }));
  return (
    <div data-setting={t("settings.dockOffset")} className="flex flex-col gap-1 border-0 border-t border-solid py-2.5" style={{ borderColor: "var(--g-hair)" }}>
      <div className="flex items-baseline gap-2 text-[12.5px]">
        <span className="flex-1">{t("settings.dockOffset")}</span>
        <span className="text-[12px] font-semibold tabular-nums">{draft} px</span>
      </div>
      <input
        type="range"
        min={0}
        max={48}
        step={1}
        value={draft}
        aria-label={t("settings.dockOffset")}
        aria-valuetext={`${draft} px`}
        onChange={(e) => setDraft(Number(e.target.value))}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
        style={{ accentColor: "var(--set-accent)" }}
      />
      <p className="m-0 text-[11px] lb-muted">{t("settings.dockOffsetHint")}</p>
    </div>
  );
}

/** « Écran » (#9): which screen the single dock lives on. « Follow the cursor » keeps the old behaviour (it moves to
 * the edge the cursor touches); a picked screen pins it there. An unplugged screen falls back to the primary one. */
function ScreenPicker({ s }: { s: Settings }) {
  const { t, lang } = useI18n();
  const [screens, setScreens] = useState<{ name: string; label: string }[]>([]);
  useEffect(() => {
    void Promise.all([availableMonitors(), primaryMonitor()]).then(([all, primary]) => {
      const named = all.filter((m) => m.name);
      // Primary first, then left to right, numbered in that order.
      named.sort((a, b) => Number(b.name === primary?.name) - Number(a.name === primary?.name) || a.position.x - b.position.x);
      setScreens(
        named.map((m, i) => ({
          name: m.name as string,
          label: `${t(m.name === primary?.name ? "settings.screenPrimary" : "settings.screenN", { n: i + 1 })} · ${m.size.width}×${m.size.height}`,
        })),
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- labels follow the language only
  }, [lang]);
  if (screens.length < 2) return null;
  const value = s.monitorPinned ? (s.monitor ?? screens[0].name) : "";
  return (
    <Row label={t("settings.screen")} hint={t("settings.screenHint")}>
      <select
        className="lb-focus max-w-[210px] rounded-full border-none px-3 py-1.5 text-[12px]"
        style={{ colorScheme: "light" }}
        aria-label={t("settings.screen")}
        value={value}
        onChange={(e) => {
          const name = e.target.value;
          update((x) => (name ? { ...x, monitor: name, monitorPinned: true } : { ...x, monitorPinned: false }));
        }}
      >
        <option value="">{t("settings.screenFollow")}</option>
        {screens.map((m) => (
          <option key={m.name} value={m.name}>{m.label}</option>
        ))}
      </select>
    </Row>
  );
}

function GeneralTab({ s }: { s: Settings }) {
  const { t, lang } = useI18n();
  const taskbarOptions: Array<{ value: TaskbarMode; label: string }> = [
    { value: "auto_hide", label: t("settings.taskbar.autoHide") },
    { value: "completely_hidden", label: t("settings.taskbar.hidden") },
    { value: "native", label: t("settings.taskbar.keep") },
  ];
  return (
    <Bento>
      <Section title={t("settings.startFolders")} icon={FolderOpen}>
        <Row label={t("settings.startMenuPosition")} icon={LayoutGrid}>
          <Segmented value={s.startMenuPosition ?? "button"} options={[
            { value: "button", label: t("settings.startMenuButton") },
            { value: "center", label: t("settings.startMenuCenter") },
          ]} onChange={(startMenuPosition) => update((x) => ({ ...x, startMenuPosition }))} />
        </Row>
        <Row label={t("settings.startSystemItems")} icon={MonitorCog}>
          <Toggle label={t("settings.startSystemItems")} checked={s.startSystemItems ?? false}
            onChange={(startSystemItems) => update((x) => ({ ...x, startSystemItems }))} />
        </Row>
        <Row label={t("sysmenu.dotflexSettings")} icon={SlidersHorizontal}>
          <Toggle label={t("sysmenu.dotflexSettings")} checked={s.startDotflexSettings ?? true}
            onChange={(startDotflexSettings) => update((x) => ({ ...x, startDotflexSettings }))} />
        </Row>
        {START_FOLDERS.map(({ id, label, icon }) => (
          <Row key={id} label={t(label)} icon={icon}>
            <Toggle label={t(label)} checked={(s.startFolders ?? DEFAULT_START_FOLDERS).includes(id)}
              onChange={(on) => update((x) => ({ ...x, startFolders: on
                ? [...new Set([...(x.startFolders ?? DEFAULT_START_FOLDERS), id])]
                : (x.startFolders ?? DEFAULT_START_FOLDERS).filter((value) => value !== id) }))} />
          </Row>
        ))}
      </Section>
      <Section title={t("settings.dock")} icon={Monitor} description={t("settings.dockDesc")}>
        <Row label={t("settings.position")}>
          <Segmented
            value={s.position}
            options={[
              { value: "bottom", label: t("menu.bottom") },
              { value: "top", label: t("menu.top") },
              { value: "left", label: t("menu.left") },
              { value: "right", label: t("menu.right") },
            ]}
            onChange={(position) => void ipc.setDockPosition(position)}
          />
        </Row>
        {(s.position === "bottom" || s.position === "top") && (
          <Row label={t("settings.barStyle")} hint={t("settings.barStyleHint")}>
            <Segmented
              value={s.fullWidth ? "full" : "floating"}
              options={[
                { value: "floating", label: t("settings.barFloating") },
                { value: "full", label: t("settings.barFull") },
              ]}
              onChange={(v) => update((x) => ({ ...x, fullWidth: v === "full" }))}
            />
          </Row>
        )}
        <Row label={t("settings.visibility")} hint={t("settings.autoHideDockHint")}>
          <Segmented
            value={s.autoHideDock ? "auto" : "always"}
            options={[
              { value: "always", label: t("settings.alwaysVisible") },
              { value: "auto", label: t("settings.autoHideShort") },
            ]}
            // Auto-hide and a reserved band exclude each other: the band would stay empty while the dock is away.
            onChange={(v) => update((x) => ({ ...x, autoHideDock: v === "auto", windowOverlap: v === "auto" ? "float" : x.windowOverlap }))}
          />
        </Row>
        <Row label={t("settings.windowOverlap")} hint={t("settings.windowOverlapHint")}>
          <Segmented
            value={s.windowOverlap === "reserve" && !s.autoHideDock ? "reserve" : "float"}
            options={[
              { value: "float", label: t("settings.overlapFloat") },
              { value: "reserve", label: t("settings.overlapReserve") },
            ]}
            onChange={(v) => update((x) => ({ ...x, windowOverlap: v, autoHideDock: v === "reserve" ? false : x.autoHideDock }))}
          />
        </Row>
        <Row label={t("settings.waveColor")}>
          <div className="flex items-center gap-3">
            <input type="color" aria-label={t("settings.waveColor")} value={s.waveColor || "#48546a"} onChange={(e) => { const waveColor = e.target.value; update((x) => ({ ...x, waveColor })); }} />
            <button type="button" className="lb-focus border-none bg-transparent text-[12px] font-semibold" style={{ color: s.waveColor ? "var(--set-accent)" : "var(--lb-muted)" }} disabled={!s.waveColor} onClick={() => update((x) => ({ ...x, waveColor: "" }))}>{t("settings.waveColorTheme")}</button>
          </div>
        </Row>
        {!(s.fullWidth && (s.position === "bottom" || s.position === "top")) && <DockOffset value={s.dockOffset ?? 10} />}
        <Row label={t("settings.allMonitors")} hint={t("settings.allMonitorsHint")}>
          <Toggle label={t("settings.allMonitors")} checked={s.dockAllMonitors ?? true} onChange={(v) => update((x) => ({ ...x, dockAllMonitors: v }))} />
        </Row>
        {!(s.dockAllMonitors ?? true) && <ScreenPicker s={s} />}
        <Row label={t("settings.hideFullscreen")} hint={t("settings.hideFullscreenHint")}>
          <Toggle label={t("settings.hideFullscreen")} checked={s.hideOnFullscreen} onChange={(v) => update((x) => ({ ...x, hideOnFullscreen: v }))} />
        </Row>
        {s.hideOnFullscreen && (
          <Row label={t("settings.fullscreenDwell")} hint={t("settings.fullscreenDwellHint")}>
            <Toggle label={t("settings.fullscreenDwell")} checked={s.fullscreenDwellReveal} onChange={(v) => update((x) => ({ ...x, fullscreenDwellReveal: v }))} />
          </Row>
        )}
        <Row label={t("settings.launchAtLogin")}>
          <Toggle label={t("settings.launchAtLogin")} checked={s.launchAtLogin} onChange={(v) => update((x) => ({ ...x, launchAtLogin: v }))} />
        </Row>
        <Row label={t("settings.ecoMode")} hint={t("settings.ecoModeHint")}>
          <Toggle label={t("settings.ecoMode")} checked={s.ecoMode} onChange={(v) => update((x) => ({ ...x, ecoMode: v }))} />
        </Row>
        <Row label={t("settings.winKeyMenu")} hint={t("settings.winKeyMenuHint")}>
          <Toggle label={t("settings.winKeyMenu")} checked={s.winKeyMenu === true} onChange={(v) => update((x) => ({ ...x, winKeyMenu: v, winKeySearch: v ? false : x.winKeySearch }))} />
        </Row>
      </Section>
      <Section span={1} title={t("settings.taskbar")} icon={PanelTop} description={t("settings.taskbarDesc")}>
        <div className="pt-1">
          <Segmented value={s.taskbarMode} options={taskbarOptions} onChange={(mode) => void ipc.setTaskbarMode(mode)} />
        </div>
        <p className="m-0 text-[11px] lb-muted">
          {s.taskbarMode === "completely_hidden" ? t("settings.taskbar.hintHidden") : s.taskbarMode === "auto_hide" ? t("settings.taskbar.hintAutoHide") : t("settings.taskbar.hintKeep")}
        </p>
      </Section>
      <Section span={1} title={t("settings.language")} icon={Search} description={t("settings.languageHint")}>
        <div className="pt-1">
          {/* ponytail: native select (7 languages no longer fit a segmented pill); swap for a glass listbox if the OS dropdown clashes. */}
          <select
            className="lb-focus w-full rounded-full border-none px-3 py-1.5 text-[12px]"
            style={{ colorScheme: "light" }}
            aria-label={t("settings.language")}
            value={lang}
            onChange={(e) => update((x) => ({ ...x, language: e.target.value as Language }))}
          >
            {LANGUAGES.map((l) => (
              <option key={l.id} value={l.id} lang={l.id}>{l.label}</option>
            ))}
          </select>
        </div>
        {/* Stacked: the language card is one column wide, a side-by-side row would squeeze the three choices. */}
        <div data-setting={t("settings.timeFormat")} className="mt-2 flex flex-col gap-1.5 border-0 border-t border-solid pt-2.5" style={{ borderColor: "var(--g-hair)" }}>
          <span className="text-[12.5px]">{t("settings.timeFormat")}</span>
          <Segmented
            value={s.timeFormat ?? "auto"}
            options={[
              { value: "auto", label: t("settings.timeAuto") },
              { value: "12h", label: t("settings.time12") },
              { value: "24h", label: t("settings.time24") },
            ]}
            onChange={(v) => update((x) => ({ ...x, timeFormat: v }))}
          />
          <p className="m-0 text-[11px] lb-muted">{t("settings.timeFormatHint")}</p>
        </div>
      </Section>
    </Bento>
  );
}

function AppearanceTab({ s }: { s: Settings }) {
  const { t, td } = useI18n();
  const colorPicker = useRef<HTMLInputElement>(null);
  const glassTheme = THEMES[s.theme]?.usesGlassShader ?? false;
  const frostLevel = Math.round((s.glassFrostLevel ?? DEFAULT_FROST_LEVEL) * 100);
  const frostKey = frostLevel < 34 ? "frost.clear" : frostLevel < 67 ? "frost.balanced" : "frost.frosted";
  const frostName = t(frostKey);
  return (
    <Bento>
      <Section title={t("settings.glassCard")} icon={AppearanceIcon} description={td(`theme.${s.theme}.desc`, t("settings.glassCard"))}>
        <div className="flex flex-wrap items-start gap-2 py-2" role="radiogroup" aria-label={t("settings.surface")}>
          {THEME_ORDER.map((id) => {
            const tokens = THEMES[id];
            const active = s.theme === id;
            return (
              <button key={id} role="radio" aria-checked={active} className="lb-focus flex w-[82px] flex-col items-center gap-1.5 rounded-xl border-none bg-transparent p-0" onClick={() => {
                update((x) => ({ ...x, theme: id, ...(id === "custom" ? { clearMode: false } : {}) }));
                if (id === "custom") {
                  const picker = colorPicker.current;
                  if (picker) {
                    try { picker.showPicker(); } catch { picker.click(); }
                  }
                }
              }}>
                <span
                  className="block h-11 w-11 rounded-full"
                  style={{
                    background: id === "transparent"
                      ? "repeating-conic-gradient(rgb(255 255 255 / 0.22) 0 25%, transparent 0 50%) 0 0 / 11px 11px"
                      : tokens.usesGlassShader
                      ? `radial-gradient(circle at 32% 28%, rgb(255 255 255 / 0.55), transparent 42%), linear-gradient(${tokens.surface}, ${tokens.surface}), linear-gradient(135deg in oklch, rgb(120 160 255), rgb(255 140 190))`
                      : `radial-gradient(circle at 32% 28%, rgb(255 255 255 / 0.35), transparent 45%), ${id === "custom" ? (s.customColor ?? "#48546a") : tokens.surface}`,
                    border: tokens.border,
                    outline: active ? "2px solid var(--set-accent)" : "2px solid transparent",
                    outlineOffset: 3,
                    transition: "outline-color 200ms",
                  }}
                />
                <span className="line-clamp-2 w-full text-center text-[11px] leading-tight" style={{ fontWeight: active ? 650 : 450, color: active ? "var(--lb-text)" : "var(--lb-muted)" }}>
                  {id === "custom" ? t("settings.customColor") : td(`theme.${id}.name`, id)}
                </span>
              </button>
            );
          })}

        </div>
        <input ref={colorPicker} type="color" tabIndex={-1} aria-label={t("settings.customColor")} value={s.customColor ?? "#48546a"} className="sr-only"
          onChange={(e) => { const customColor = e.target.value; update((x) => ({ ...x, theme: "custom", customColor, clearMode: false })); }} />
        <div className="flex flex-col gap-1 border-0 border-t border-solid pt-3" style={{ borderColor: "var(--g-hair)", opacity: glassTheme ? 1 : 0.5 }}>
          <div className="flex items-baseline gap-2 text-[12.5px]">
            <span className="flex-1">{t("settings.frost")}</span>
            <span className="text-[12px] font-semibold tabular-nums">{glassTheme ? `${frostName} · ${formatPercent(frostLevel)}` : t("settings.frostHint")}</span>
          </div>
          <input
            type="range"
            data-testid="frost-slider"
            min={0}
            max={100}
            step={1}
            value={frostLevel}
            disabled={!glassTheme}
            aria-label={t("settings.frost")}
            aria-valuetext={`${frostName}, ${formatPercent(frostLevel)}`}
            onChange={(e) => {
              const glassFrostLevel = Number(e.target.value) / 100;
              update((x) => ({ ...x, glassFrostLevel }));
            }}
            style={{ accentColor: "var(--set-accent)" }}
          />
          <div className="flex justify-between text-[10.5px] lb-muted">
            <span>{t("frost.clear")}</span>
            <span>{t("frost.frosted")}</span>
          </div>
        </div>
      </Section>
      <Section title={t("settings.dockRadius")} icon={MonitorCog} description={t("settings.dockRadiusHint")}>
        <Row label={t("settings.radius")} hint={`${s.dockRadius ?? 22}px`}>
          <input type="range" min={8} max={28} step={1}
            aria-label={t("settings.radius")} value={Math.min(28, s.dockRadius ?? 22)}
            onChange={(e) => update((x) => ({ ...x, dockRadius: Number(e.target.value) }))}
            className="w-[min(42vw,360px)] cursor-pointer" style={{ accentColor: "var(--set-accent)" }} />
        </Row>
      </Section>
      <Section title={t("settings.surface")} icon={ColorIcon} description={t("settings.surfaceDesc")}>
        <Row label={t("sysmenu.clear")} hint={t("settings.clearHint")}>
          <Toggle label={t("sysmenu.clear")} checked={s.clearMode} onChange={(v) => update((x) => ({ ...x, clearMode: v }))} />
        </Row>
        <Row label={t("settings.dockHeight")} hint={`${SIZES[s.size].height}px`}>
          <Segmented value={s.size} options={SIZE_ORDER.map((id) => ({ value: id, label: t(`size.${id}`) }))} onChange={(size) => update((x) => ({ ...x, size }))} />
        </Row>
        <Row label={t("settings.accent")}>
          <input type="color" aria-label={t("settings.accent")} value={s.accent} onChange={(e) => update((x) => ({ ...x, accent: e.target.value }))} className="h-7 w-10 cursor-pointer rounded border-none bg-transparent" />
        </Row>
      </Section>
      <Section title={t("settings.exclusiveThemes")}>
        <button type="button" className="dfx-blood-card lb-focus" aria-label="Blood Moon" aria-pressed={s.theme === "blood"} onClick={() => update((x) => ({ ...x, theme: "blood" }))}>
          <img src="/blood-card.jpg" alt="" draggable={false} />
          {/* Optional frames of your own, same size as blood-card.jpg; a missing file is simply not shown. */}
          <img src="/blood-card-blink.jpg" alt="" className="dfx-blood-blink" onError={(e) => { e.currentTarget.style.display = "none"; }} />
          <img src="/blood-card-rest.jpg" alt="" className="dfx-blood-rest" onError={(e) => { e.currentTarget.style.display = "none"; }} />
          <svg viewBox="0 0 24 24" aria-hidden className="dfx-blood-heart"><path d="M12 21C5 16 2 12 2 8a5 5 0 0 1 10-2 5 5 0 0 1 10 2c0 4-3 8-10 13z" /></svg>
        </button>
        <button type="button" className="dfx-space-card lb-focus" aria-pressed={s.theme === "space"} onClick={() => update((x) => ({ ...x, theme: "space" }))}>
          <span className="dfx-space-bot"><StartSoundGlyph /></span>
          <span className="text-[14px] font-bold">Space {s.theme === "space" ? "✓" : ""}</span>
          <span className="text-[11px]">X_X ✦ ⋆ ˚</span>
        </button>
      </Section>
    </Bento>
  );
}

function WidgetsTab({ s }: { s: Settings }) {
  const { t } = useI18n();
  return (
    <Bento>
      <Section
        title={t("settings.addWidgets")}
        icon={LayoutGrid}
        description={t("settings.addWidgetsDesc")}
        aside={
          <button data-testid="settings-add-widgets" className="lgs-primary lb-focus flex shrink-0 items-center gap-1.5 rounded-full border-none px-3.5 py-1.5 text-[12px] font-semibold" onClick={() => void ipc.openWindow("picker").catch(() => undefined)}>
            <LayoutGrid size={13} strokeWidth={2.4} /> {t("menu.addWidgets")}
          </button>
        }
      />
      <Section title={t("settings.appsScope")} icon={Monitor} description={t("settings.appsScopeHint")}>
        <Segmented value={s.appsScope ?? "all"} options={[
          { value: "all", label: t("settings.appsScope.all") },
          { value: "monitor", label: t("settings.appsScope.monitor") },
        ]} onChange={(appsScope) => update((x) => ({ ...x, appsScope }))} />
      </Section>
      <Section title={t("settings.appsMax")} icon={LayoutGrid} description={t("settings.appsMaxHint")}>
        <Segmented value={String(s.appsMax ?? 0)}
          options={["0", "4", "6", "8", "10", "12"].map((v) => ({ value: v, label: v === "0" ? t("settings.appsMax.all") : v }))}
          onChange={(v) => update((x) => ({ ...x, appsMax: Number(v) }))} />
      </Section>
      <Section title={t("settings.appVolumeStep")} icon={Volume2} description={t("settings.appVolumeStepHint")}>
        <Segmented value={String(s.appVolumeStep ?? 5)}
          options={APP_VOLUME_STEPS.map((v) => ({ value: String(v), label: formatPercent(v) }))}
          onChange={(v) => update((x) => ({ ...x, appVolumeStep: Number(v) }))} />
      </Section>
    </Bento>
  );
}

const CAPABILITY_LABEL: Record<Capability, TranslationKey> = {
  "clipboard:read": "cap.clipboard",
  "system:audio": "cap.audio",
  "system:display": "cap.display",
  "system:power": "cap.power",
  "system:windows": "cap.windows",
  "system:network": "cap.network",
  "system:devices": "cap.devices",
  "fs:read": "cap.files",
  "fs:appdata": "cap.localData",
};

/** A recipe's dock in miniature: one bar per widget, sized by its span (the apps strip in the accent). */
function RecipeStrip({ layout }: { layout: Recipe["layout"] }) {
  const width = (span: string, id: string) => (span === "auto" ? (id === "apps" ? 34 : 8) : span === "1x1" ? 8 : span === "2x1" ? 16 : 24);
  return (
    <span className="flex h-4 shrink-0 items-center gap-[3px] rounded-full px-1" style={{ background: "color-mix(in oklch, var(--lb-text) 6%, transparent)", boxShadow: "inset 0 0 0 1px color-mix(in oklch, var(--lb-text) 10%, transparent)" }} aria-hidden="true">
      {layout.slice(0, 14).map((item, i) => (
        <span key={i} className="h-2 rounded-full" style={{ width: width(item.span, item.widgetId), background: item.widgetId === "apps" ? "var(--set-accent)" : "color-mix(in oklch, var(--lb-text) 34%, transparent)" }} />
      ))}
    </span>
  );
}

/** Settings › Modules: recipes (starter presets, import / export `.dotflex-recipe.json`) and the module list
 *  (switch a widget module off: it leaves the dock and the picker, its place in the layout is kept). */
function ModulesTab({ s }: { s: Settings }) {
  const i18n = useI18n();
  const { t } = i18n;
  const [pending, setPending] = useState<Recipe | null>(null);
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(null);
  const [filter, setFilter] = useState("");
  const fileRef = useRef<HTMLInputElement | null>(null);
  const disabled = s.disabledModules ?? [];
  const recipeName = (r: Recipe & { id?: string }) => (r.id ? i18n.td(`recipes.${r.id}.name`, r.name) : r.name || t("recipes.untitled"));

  const importFile = async (file: File) => {
    try {
      setPending(parseRecipe(await file.text(), (id) => getWidget(id)?.sizes));
      setNote(null);
    } catch (e) {
      const code = errorMessage(e);
      setNote({ text: i18n.td(`recipes.error.${code}`, t("recipes.error.format")), error: true });
    }
  };
  const apply = async (recipe: Recipe) => {
    setPending(null);
    try {
      if (recipe.layout.length) await ipc.saveLayout(recipe.layout.map((l) => newInstance(l.widgetId, l.span)));
      await patchSettings((x) => applyRecipeSettings(x, recipe));
      setNote({ text: t("recipes.applied", { name: recipeName(recipe) }) });
    } catch (e) {
      setNote({ text: errorMessage(e), error: true });
    }
  };
  const exportCurrent = async () => {
    try {
      const name = t("recipes.myDock");
      const layout = sanitizeLayout(await ipc.getLayout());
      const path = await ipc.exportRecipe(name, recipeFrom(name, "", s, layout));
      setNote({ text: t("recipes.exported", { path }) });
    } catch (e) {
      setNote({ text: errorMessage(e), error: true });
    }
  };
  const toggleModule = (id: string, on: boolean) =>
    update((x) => {
      const rest = (x.disabledModules ?? []).filter((d) => d !== id);
      return { ...x, disabledModules: on ? rest : [...rest, id] };
    });

  const q = filter.trim();
  const shown = q ? searchWidgets(q, "All", i18n) : WIDGETS;
  return (
    <Bento>
      <Section
        title={t("recipes.title")} icon={Puzzle}
        description={t("recipes.desc")}
        aside={
          <span className="flex shrink-0 gap-1.5">
            <button className="lgs-btn lb-focus flex items-center gap-1.5 rounded-full border-none px-3 py-1 text-[12px] font-semibold" onClick={() => fileRef.current?.click()}>
              <Upload size={12} strokeWidth={2.4} /> {t("recipes.import")}
            </button>
            <button className="lgs-btn lb-focus flex items-center gap-1.5 rounded-full border-none px-3 py-1 text-[12px] font-semibold" onClick={() => void exportCurrent()}>
              <Download size={12} strokeWidth={2.4} /> {t("recipes.export")}
            </button>
          </span>
        }
      >
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void importFile(f);
          }}
        />
        {note && (
          <div className="text-[11.5px]" style={{ color: note.error ? "var(--lb-red)" : "var(--lb-muted)", overflowWrap: "anywhere" }} role="status">
            {note.text}
          </div>
        )}
        {pending && (
          <div className="flex items-center gap-3 rounded-[14px] px-3 py-2.5" style={{ background: "color-mix(in srgb, var(--set-accent) 14%, transparent)", boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--set-accent) 45%, transparent)" }} role="alertdialog" aria-label={t("recipes.confirmTitle", { name: recipeName(pending) })}>
            <RecipeStrip layout={pending.layout} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[12.5px] font-semibold">{t("recipes.confirmTitle", { name: recipeName(pending) })}</div>
              <div className="text-[11px] lb-muted">{t("recipes.confirmHint")}</div>
            </div>
            <button className="lb-focus border-none bg-transparent px-1 text-[12px] lb-muted" onClick={() => setPending(null)}>
              {t("sysmenu.cancel")}
            </button>
            <button className="lgs-primary lb-focus rounded-full border-none px-3.5 py-1.5 text-[12px] font-semibold" onClick={() => void apply(pending)} autoFocus>
              {t("recipes.apply")}
            </button>
          </div>
        )}
        {STARTER_RECIPES.map((r) => (
          <div key={r.id} data-setting={recipeName(r)} className="flex items-center gap-3 border-0 border-t border-solid py-2.5 first:border-t-0" style={{ borderColor: "var(--g-hair)" }}>
            <RecipeStrip layout={r.layout} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[12.5px]">{recipeName(r)}</div>
              <div className="text-[11px] lb-muted">{i18n.td(`recipes.${r.id}.desc`, r.description)}</div>
            </div>
            <button className="lgs-btn lb-focus shrink-0 rounded-full border-none px-3 py-1 text-[12px] font-semibold" style={{ color: "var(--set-accent)" }} onClick={() => setPending(r)}>
              {t("recipes.apply")}
            </button>
          </div>
        ))}
      </Section>

      <Section
        title={t("modules.title")} icon={LayoutGrid}
        description={t("modules.desc", { on: WIDGETS.length - disabled.length, total: WIDGETS.length })}
        aside={
          <label className="lgs-seg flex h-8 w-[190px] shrink-0 items-center gap-2 rounded-full px-3">
            <Search size={13} className="shrink-0 lb-muted" />
            <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={t("modules.filter")} aria-label={t("modules.filter")} className="min-w-0 flex-1 border-none bg-transparent text-[12px] outline-none" style={{ color: "var(--lb-text)" }} />
          </label>
        }
      >
        {CATEGORIES.map((category) => {
          const defs = shown.filter((d) => d.category === category);
          if (defs.length === 0) return null;
          return (
            <div key={category} className="pt-1.5">
              <div className="pb-0.5 text-[10.5px] font-semibold uppercase tracking-[0.06em] lb-faint">{categoryLabel(category, i18n)}</div>
              {defs.map((def) => {
                const Icon = def.icon;
                const on = !disabled.includes(def.id);
                return (
                  <div key={def.id} data-testid={`module-${def.id}`} className="flex items-center gap-3 border-0 border-t border-solid py-2 first:border-t-0" style={{ borderColor: "var(--g-hair)", opacity: on ? 1 : 0.62 }}>
                    <Icon size={16} strokeWidth={2.2} className="shrink-0" style={{ color: on ? "var(--set-accent)" : "var(--lb-muted)" }} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[12.5px]">{widgetName(def, i18n)}</div>
                      <div className="flex flex-wrap items-center gap-1 pt-0.5">
                        {(def.capabilities ?? []).length === 0 ? (
                          <span className="text-[10.5px] lb-faint">{t("cap.none")}</span>
                        ) : (
                          (def.capabilities ?? []).map((c) => (
                            <span key={c} className="rounded-full px-1.5 text-[10px] leading-[16px]" style={{ background: "color-mix(in oklch, var(--lb-text) 7%, transparent)", boxShadow: "inset 0 0 0 1px color-mix(in oklch, var(--lb-text) 10%, transparent)", color: "var(--lb-muted)" }}>
                              {t(CAPABILITY_LABEL[c])}
                            </span>
                          ))
                        )}
                      </div>
                    </div>
                    <Toggle label={widgetName(def, i18n)} checked={on} onChange={(v) => toggleModule(def.id, v)} />
                  </div>
                );
              })}
            </div>
          );
        })}
      </Section>
    </Bento>
  );
}

/** « CSS personnalisé » (#15): power users restyle the docks (gaps, padding, fonts, a widget by its
 * `[data-instance]`). Saved when the field loses focus; the backend caps it at 32 KB. */
function CustomCss({ value }: { value: string }) {
  const { t } = useI18n();
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const commit = () => draft !== value && update((x) => ({ ...x, customCss: draft }));
  return (
    <Section title={t("settings.customCss")} icon={Settings2} description={t("settings.customCssHint")}>
      <textarea
        data-setting={t("settings.customCss")}
        value={draft}
        maxLength={32 * 1024}
        spellCheck={false}
        rows={6}
        placeholder={".lb-pill { --lb-gap: 12px; }"}
        aria-label={t("settings.customCss")}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        className="lb-focus mt-1 w-full resize-y rounded-lg border-none px-2.5 py-2 font-mono text-[11.5px] outline-none"
        style={{ background: "var(--lb-track)", color: "var(--lb-text)" }}
      />
    </Section>
  );
}

function AdvancedTab({ s }: { s: Settings }) {
  const { t } = useI18n();
  const [glass, setGlass] = useState("");
  useEffect(() => {
    const load = () => void ipc.getGlassStatus().then(setGlass);
    load();
    const t = window.setInterval(load, 2000);
    return () => window.clearInterval(t);
  }, []);
  return (
    <Bento>
      <Section title={t("settings.testing")} icon={Bug}>
        <Row label={t("settings.setupGuide")} hint={t("settings.setupGuideHint")}>
          <button
            className="lgs-btn lb-focus flex items-center gap-1 rounded-lg border-none px-2.5 py-1 text-[12px]"
            onClick={() => void ipc.openWindow("setup").then(() => ipc.closeWindow("settings")).catch(() => undefined)}
          >
            <RefreshCw size={12} /> {t("settings.replaySetup")}
          </button>
        </Row>
      </Section>
      <Section title={t("settings.data")} icon={HardDrive}>
        <Row label={t("settings.storage")} hint={t("settings.storageHint")}>
          <span className="text-[11.5px] lb-muted">%APPDATA%\dotflex\dotflex.db</span>
        </Row>
        <Row label={t("settings.glassCapture")} hint={t("settings.glassCaptureHint")}>
          <span className="max-w-[260px] truncate text-[11.5px] lb-muted" title={glass}>{glass || "–"}</span>
        </Row>
      </Section>
      <CustomCss value={s.customCss ?? ""} />
      <Section title={t("settings.safety")} icon={Shield}>
        <Row label={t("settings.restoreNow")} hint={t("settings.restoreNowHint")}>
          <button className="lgs-btn lb-focus flex items-center gap-1 rounded-lg border-none px-2.5 py-1 text-[12px]" onClick={() => void ipc.setTaskbarMode("native")}>
            <Monitor size={12} /> {t("common.restore")}
          </button>
        </Row>
        <Row label={t("settings.restoreQuit")}>
          <button className="lgs-danger lb-focus flex items-center gap-1 rounded-lg border-none px-2.5 py-1 text-[12px] font-semibold" onClick={() => void ipc.restoreTaskbarAndQuit()}>
            <Power size={12} /> {t("common.quit")}
          </button>
        </Row>
      </Section>
    </Bento>
  );
}

/** Case- and accent-insensitive ("apparence" finds "Apparence", "meteo" finds "Météo"). */
const APPEARANCE_DEFAULTS: Partial<Settings> = {
  theme: "matte-glass",
  customColor: "#48546a",
  size: "medium",
  accent: "#0A84FF",
  glassFrostLevel: DEFAULT_FROST_LEVEL,
  clearMode: false,
  musicAmbiance: false,
  glassBulge: true,
  captureVisible: false,
  barOutline: true,
  waveColor: "",
  dockRadius: 22,
  glassRefraction: 1,
};

/** Bottom bar: checks GitHub when Settings opens, offers to install a newer version. */
function UpdateBar({ current }: { current: string }) {
  const { lang } = useI18n();
  const ru = lang === "ru";
  const [busy, setBusy] = useState(true);
  const [found, setFound] = useState<string | null>(null);
  const [error, setError] = useState("");
  const run = async (install: boolean) => {
    setBusy(true);
    setError("");
    try {
      if (install) await ipc.installUpdate();
      else setFound(await ipc.checkUpdate());
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => void run(false), []);
  const text = error ? (ru ? "Не получилось: " : "Failed: ") + error
    : busy ? (found ? (ru ? "Устанавливаю…" : "Installing…") : ru ? "Проверяю обновления…" : "Checking for updates…")
    : found ? (ru ? `Доступна версия ${found}` : `Version ${found} is available`)
    : ru ? "У вас последняя версия" : "You are up to date";
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2.5" role="status">
      <span className="dfx-mark"><DotflexFace mood={busy ? "busy" : error ? "idle" : found ? "new" : "happy"} /></span>
      <span className="min-w-0 flex-1" title={text}>
        <span className="block truncate text-[12px] font-semibold">{text}</span>
        <span className="block truncate text-[10.5px] lb-muted">{current && `Dotflex v${current}`}</span>
      </span>
      <button type="button" className="lgs-btn lb-focus shrink-0 rounded-full border-none px-3 py-1.5 text-[12px] font-semibold disabled:opacity-60"
        style={found ? { background: "var(--set-accent)", color: "#000" } : undefined} disabled={busy} onClick={() => void run(Boolean(found))}>
        {found ? (ru ? "Обновить" : "Update") : ru ? "Проверить" : "Check"}
      </button>
    </div>
  );
}

export function SettingsModal() {
  const settings = useSettings();
  const i18n = useI18n();
  const { t } = i18n;
  // The window is created on demand; the tab to open arrives in its URL.
  const [tab, setTab] = useState<Tab>(() => {
    const requested = new URLSearchParams(window.location.search).get("tab");
    return TABS.some((x) => x.id === requested) ? (requested as Tab) : "general";
  });
  const [query, setQuery] = useState("");
  /** Label of the setting a search result jumped to: scrolled into view and flashed once rendered. */
  const [focusSetting, setFocusSetting] = useState<string | null>(null);
  const [version, setVersion] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const ambient: string[] = [];
  // Dark clear glass over the live desktop behind the window (tokens: `.lgs` in index.css). White text
  // everywhere: PanelBackdrop smokes the glass more over bright desktops (`--g-dim` / `--g-veil`).
  const [backdrop, setBackdrop] = useState<BackdropState>("pending");
  const badges: Partial<Record<Tab, string>> = {};

  useEffect(() => {
    void getVersion().then(setVersion).catch(() => undefined);
    const off = subscribe("settings:navigate", (t) => {
      if (TABS.some((x) => x.id === t)) setTab(t as Tab);
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") void ipc.closeWindow("settings");
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      off();
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  // A search result was picked: once its tab has rendered, bring the row into view and flash it.
  useEffect(() => {
    if (!focusSetting) return;
    const frame = window.requestAnimationFrame(() => {
      const row = document.querySelector<HTMLElement>(`[data-setting="${CSS.escape(focusSetting)}"]`);
      if (row) {
        row.closest("[data-settings-section]")?.dispatchEvent(new Event("reveal-settings-section"));
      }
      window.requestAnimationFrame(() => {
      if (row) {
        row.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
        row.classList.remove("lgs-flash");
        void row.offsetWidth; // restart the animation when the same row is picked twice
        row.classList.add("lgs-flash");
      }
      setFocusSetting(null);
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [focusSetting, tab]);

  // Every change is written by the backend before it echoes the new document back.
  useEffect(() => {
    if (!settings) return;
    setSaving(true);
    const timer = window.setTimeout(() => setSaving(false), 500);
    return () => window.clearTimeout(timer);
  }, [settings]);

  useEffect(() => {
    if (!confirmReset) return;
    const timer = window.setTimeout(() => setConfirmReset(false), 3500);
    return () => window.clearTimeout(timer);
  }, [confirmReset]);

  const q = query.trim();
  // Tabs match on their own name or on any setting they hold.
  const tabTexts = (id: Tab, label: TranslationKey, group: TranslationKey) => [
    ...both(t, label),
    ...both(t, group),
    ...SETTING_INDEX.filter((x) => x.tab === id).flatMap((x) => both(t, x.label)),
  ];
  const nav = NAV.map((g) => ({ ...g, items: q ? smartFilter(g.items, q, (i) => tabTexts(i.id, i.label, g.group)) : g.items })).filter((g) => g.items.length > 0);
  const settingHits = q ? smartFilter(SETTING_INDEX, q, (x) => [...both(t, x.label), ...(x.hint ? both(t, x.hint) : [])]).slice(0, 8) : [];
  const widgetHits = q ? searchWidgets(q, "All", i18n).slice(0, 5) : [];
  const jumpTo = (hit: (typeof SETTING_INDEX)[number]) => {
    setTab(hit.tab);
    setFocusSetting(t(hit.label));
  };
  const current = TABS.find((x) => x.id === tab);

  const rootStyle = {
    "--lb-amb-1": ambient[0] ?? "transparent",
    "--lb-amb-2": ambient[1] ?? ambient[0] ?? "transparent",
    "--lb-amb-3": ambient[2] ?? ambient[0] ?? "transparent",
    "--set-accent": ambient[0] ?? "#60A5FA",
    color: "var(--lb-text)",
    transition: "--lb-amb-1 900ms ease, --lb-amb-2 900ms ease, --lb-amb-3 900ms ease",
  } as CSSProperties;

  return (
    <div className="flex h-full w-full">
      <div className="lgs relative flex h-full w-full overflow-hidden rounded-[20px]" style={rootStyle} data-ambient={ambient.length > 0 ? "on" : "off"} data-backdrop={backdrop}>
        <PanelBackdrop onState={setBackdrop} />
        <span className="dfx-watermark" aria-hidden><DotflexFace size={360} /></span>
        {/* Smoke over the whole window (stronger over bright desktops), music colours from the top edge. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "linear-gradient(180deg in oklch, color-mix(in oklch, var(--lb-amb-1) 18%, transparent) 0%, color-mix(in oklch, var(--lb-amb-2) 8%, transparent) 38%, transparent 62%), rgb(6 8 12 / var(--g-veil))",
          }}
        />
        {/* ------------------------------------------------ floating glass sidebar */}
        <nav
          data-tauri-drag-region
          aria-label={t("settings.title")}
          className="lgs-glass lgs-side relative m-3 flex w-[228px] shrink-0 flex-col gap-3 rounded-[20px] p-3"
        >
          <div data-tauri-drag-region className="flex items-center gap-2 px-1 pt-0.5">
            <SpaceHelmet className="h-9 w-9 shrink-0" />
            <span data-tauri-drag-region className="text-[15px] font-bold tracking-tight">Dotflex</span>
            {version && (
              <span
                data-testid="version-badge"
                className="min-w-0 truncate rounded-full px-1.5 py-[1px] text-[10px] font-semibold tabular-nums lb-muted"
                style={{ background: "var(--g-hair)" }}
              >
                v{version}
              </span>
            )}
          </div>

          <label className="flex items-center gap-2 rounded-full px-3 py-1.5">
            <Search size={13} strokeWidth={2.4} className="shrink-0 lb-muted" />
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                if (settingHits[0]) jumpTo(settingHits[0]);
                else if (nav[0]?.items[0]) setTab(nav[0].items[0].id);
              }}
              placeholder={t("settings.search")}
              aria-label={t("settings.search")}
              className="min-w-0 flex-1 border-none bg-transparent text-[12px] outline-none"
              style={{ color: "var(--lb-text)" }}
            />
            <kbd className="shrink-0 rounded-md px-1.5 text-[10px] font-semibold lb-muted" style={{ background: "var(--g-hair)", fontFamily: "inherit" }}>
              Ctrl K
            </kbd>
          </label>

          <div className="lb-thin-scroll -mx-1 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-1">
            {settingHits.length > 0 && (
              <div data-testid="settings-hits" className="flex flex-col gap-0.5">
                <div className="px-2 pb-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] lb-faint">{t("settings.title")}</div>
                {settingHits.map((hit) => (
                  <button
                    key={`${hit.tab}-${hit.label}`}
                    className="lb-focus flex flex-col items-start rounded-[12px] border-none px-3 py-1.5 text-start"
                    style={{ background: "transparent", color: "var(--lb-text)" }}
                    onClick={() => jumpTo(hit)}
                  >
                    <span className="w-full truncate text-[12.5px] font-semibold">{t(hit.label)}</span>
                    <span className="w-full truncate text-[10.5px] lb-muted">{t(TABS.find((x) => x.id === hit.tab)?.label ?? "settings.title")}</span>
                  </button>
                ))}
              </div>
            )}
            {widgetHits.length > 0 && (
              <div data-testid="settings-widget-hits" className="flex flex-col gap-0.5">
                <div className="px-2 pb-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] lb-faint">{t("settings.tab.widgets")}</div>
                {widgetHits.map((w) => (
                  <button
                    key={w.id}
                    className="lb-focus flex flex-col items-start rounded-[12px] border-none px-3 py-1.5 text-start"
                    style={{ background: "transparent", color: "var(--lb-text)" }}
                    onClick={() => void ipc.openWindow("picker").catch(() => undefined)}
                  >
                    <span className="w-full truncate text-[12.5px] font-semibold">{widgetName(w, i18n)}</span>
                    <span className="w-full truncate text-[10.5px] lb-muted">{widgetDescription(w, i18n)}</span>
                  </button>
                ))}
              </div>
            )}
            {nav.map((g) => (
              <div key={g.group} className="flex flex-col gap-0.5">
                <div className="px-2 pb-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] lb-faint">{t(g.group)}</div>
                {g.items.map(({ id, label, icon: Icon }) => {
                  const active = tab === id;
                  return (
                    <button
                      key={id}
                      aria-current={active ? "page" : undefined}
                      className={`lb-focus flex items-center gap-2.5 rounded-full border-none px-3 py-[7px] text-start text-[12.5px]${active ? " lb-glass-capsule" : ""}`}
                      style={active ? { color: "var(--lb-text)", fontWeight: 650 } : { background: "transparent", color: "var(--lb-text)", fontWeight: 450 }}
                      onClick={() => setTab(id)}
                    >
                      <Icon size={15} strokeWidth={active ? 2.5 : 2.1} style={{ color: active ? "var(--set-accent)" : "var(--lb-muted)" }} />
                      <span className="min-w-0 flex-1 truncate">{t(label)}</span>
                      {badges[id] && (
                        <span
                          className="shrink-0 rounded-full px-1.5 text-[10px] font-semibold tabular-nums"
                          style={{ background: active ? "color-mix(in oklch, var(--set-accent) 16%, transparent)" : "var(--g-hair)", color: active ? "var(--set-accent)" : "var(--lb-muted)" }}
                        >
                          {badges[id]}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
            {nav.length === 0 && settingHits.length === 0 && widgetHits.length === 0 && <div className="px-2 text-[12px] lb-muted">{t("settings.noMatch")}</div>}
          </div>
        </nav>

        {/* ------------------------------------------------ bento canvas */}
        <div className="lgs-main relative flex min-w-0 flex-1 flex-col">
          <div data-tauri-drag-region className="flex items-center gap-3 pb-3 ps-2 pe-4 pt-5">
            <h2 data-tauri-drag-region className="m-0 min-w-0 flex-1 truncate text-[20px] font-bold tracking-tight" style={{ textShadow: "var(--g-title-shadow)" }}>
              {t(current?.label ?? "settings.title")}
            </h2>
            <button className="lb-icon-btn h-8 w-8" onClick={() => void ipc.closeWindow("settings")} aria-label={t("common.close")}>
              <X size={16} />
            </button>
          </div>
          <div className="lb-thin-scroll flex-1 overflow-y-auto pb-20 ps-2 pe-4">
            <div key={tab} className="dfx-page">
            {!settings ? (
              <div className="py-10 text-center lb-muted">{t("common.loading")}</div>
            ) : tab === "general" ? (
              <GeneralTab s={settings} />
            ) : tab === "appearance" ? (
              <AppearanceTab s={settings} />
            ) : tab === "widgets" ? (
              <WidgetsTab s={settings} />
            ) : tab === "modules" ? (
              <ModulesTab s={settings} />
            ) : (
              <AdvancedTab s={settings} />
            )}
            </div>
          </div>

          {/* floating action / status bar */}
          <div
            className="lgs-glass absolute bottom-3 start-2 end-4 flex items-center gap-3 rounded-full py-1.5 ps-1.5 pe-4"
          >
            <button
              className={`${confirmReset ? "lgs-danger" : "lgs-btn"} lb-focus rounded-full border-none px-3 py-1.5 text-[12px] font-semibold`}
              disabled={!settings}
              onClick={() => {
                if (!confirmReset) return setConfirmReset(true);
                setConfirmReset(false);
                update((x) => ({ ...x, ...APPEARANCE_DEFAULTS }));
              }}
            >
              {confirmReset ? t("settings.resetConfirm") : t("settings.resetDefaults")}
            </button>
            {confirmReset ? <span className="min-w-0 flex-1 truncate text-[11.5px] lb-faint">{t("settings.resetScope")}</span> : <UpdateBar current={version} />}
            <span className="flex shrink-0 items-center gap-1.5 text-[11.5px]" role="status" style={{ color: saving ? "var(--lb-muted)" : "var(--lb-green)" }}>
              {saving ? <RefreshCw size={12} className="animate-spin" /> : <Check size={12} strokeWidth={2.8} />}
              {saving ? t("common.saving") : t("settings.allSaved")}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
