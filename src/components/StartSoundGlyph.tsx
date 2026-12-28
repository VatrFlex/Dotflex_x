import { useEffect, useRef, useState } from "react";
import { subscribePulse } from "../lib/pulse";

/** The Start mark: a still X_X; pressing the button shows ^_^ and « NYA <3 » for a moment. */
export function StartSoundGlyph() {
  const root = useRef<SVGSVGElement>(null);
  const [happy, setHappy] = useState(false);
  const [singing, setSinging] = useState(false);
  useEffect(() => {
    let quiet = 0;
    const off = subscribePulse(({ peak }) => {
      if (peak < 0.02) return;
      setSinging(true);
      window.clearTimeout(quiet);
      quiet = window.setTimeout(() => setSinging(false), 700);
    });
    return () => { window.clearTimeout(quiet); off(); };
  }, []);
  useEffect(() => {
    const button = root.current?.closest("button");
    if (!button) return;
    let timer = 0;
    const press = () => {
      window.clearTimeout(timer);
      setHappy(true);
      timer = window.setTimeout(() => setHappy(false), 1400);
    };
    button.addEventListener("pointerdown", press);
    button.addEventListener("click", press);
    return () => {
      window.clearTimeout(timer);
      button.removeEventListener("pointerdown", press);
      button.removeEventListener("click", press);
    };
  }, []);
  return (
    <>
    {/* Space theme: our own robot; X's run across its screen while sound plays. */}
    <svg viewBox="0 0 60 60" aria-hidden="true" className="dfx-bot pointer-events-none h-full w-full overflow-visible" data-singing={singing} data-happy={happy}>
      <g className="dfx-bot-head">
        <path d="M17 12 11 4M43 12 49 4" stroke="#aeb8d8" strokeWidth="2.5" />
        <circle className="dfx-bot-star" cx="11" cy="4" r="3.2" fill="#7df9ff" /><circle className="dfx-bot-star" cx="49" cy="4" r="3.2" fill="#ff7ad9" />
        <path d="M16 11H44L56 23V45L46 55H14L4 45V23Z" fill="#c9d1e8" stroke="#6b7398" strokeWidth="2" />
        <rect x="9" y="21" width="42" height="21" rx="7" fill="#070a18" />
        <svg x="11" y="23" width="38" height="17" viewBox="0 0 38 17" overflow="hidden">
          {happy ? <path d="M6 11 11 5 16 11M22 11 27 5 32 11" fill="none" stroke="#7df9ff" strokeWidth="2.6" /> : singing ? (
            <g className="dfx-bot-run" stroke="#7df9ff" strokeWidth="2.2">
              {[-3, -2, -1, 0, 1, 2].map((i) => <path key={i} d={`M${i * 13 + 5} 4l8 9m0-9l-8 9`} />)}
            </g>
          ) : <path d="M7 4l8 9m0-9l-8 9M23 4l8 9m0-9l-8 9" stroke="#7df9ff" strokeWidth="2.6" />}
        </svg>
        <path d="M23 46v5M30 46v5M37 46v5" stroke="#6b7398" strokeWidth="2.5" />
      </g>
    </svg>
    <svg ref={root} viewBox="0 0 60 60" aria-hidden="true" className="dfx-mark-xx pointer-events-none block h-full w-full overflow-visible" style={{ color: "var(--lb-text)" }}>
      {happy ? (
        <>
          <path d="M7 35L17 24L27 35M33 35L43 24L53 35" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
          <text x="30" y="15" textAnchor="middle" fontSize="13" fontWeight="800" fill="currentColor">NYA &lt;3</text>
        </>
      ) : (
        <path d="M5 19H11L17 27L23 19H29L20 31L29 43H23L17 35L11 43H5L14 31ZM32 19H38L44 27L50 19H56L47 31L56 43H50L44 35L38 43H32L41 31Z" fill="currentColor" />
      )}
      {singing && !happy ? (
        [24, 29, 34].map((x, i) => <rect key={x} className="dfx-sing" x={x} y="45" width="3.4" height="4" rx="1" fill="currentColor" style={{ animationDelay: `${i * 0.18}s` }} />)
      ) : (
        <rect x="25" y="46" width="12" height="2.6" rx="1.1" fill="currentColor" />
      )}
    </svg>
    </>
  );
}
