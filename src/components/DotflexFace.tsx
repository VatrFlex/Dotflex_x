export type FaceMood = "idle" | "busy" | "happy" | "new";

/** The X_X mark (public/dotflex-mark.svg) with moods: ^_^ when up to date, O_O when an update waits. */
export function DotflexFace({ mood = "idle", size = 26 }: { mood?: FaceMood; size?: number | string }) {
  return (
    <svg className="dfx-face" data-mood={mood} width={size} height={size} viewBox="0 0 60 60" aria-hidden>
      {mood === "happy" ? (
        <path d="M6 37 14 24 22 37M38 37 46 24 54 37" fill="none" stroke="currentColor" strokeWidth="5" />
      ) : mood === "new" ? (
        <g fill="none" stroke="currentColor" strokeWidth="5"><circle cx="14" cy="31" r="9" /><circle cx="46" cy="31" r="9" /></g>
      ) : (
        <g fill="currentColor">
          <path className="dfx-eye" d="M5 19H11L17 27 23 19H29L20 31 29 43H23L17 35 11 43H5L14 31Z" />
          <path className="dfx-eye" d="M32 19H38L44 27 50 19H56L47 31 56 43H50L44 35 38 43H32L41 31Z" />
        </g>
      )}
      <rect x="24" y="46" width="12" height="3" rx="1.2" fill="currentColor" />
    </svg>
  );
}
