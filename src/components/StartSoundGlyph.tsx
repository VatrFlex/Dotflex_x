import { useEffect, useRef, useState } from "react";
import { SpaceHelmet } from "./SpaceHelmet";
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
    {/* Space theme: the helmet. */}
    <SpaceHelmet singing={singing} happy={happy} className="dfx-bot h-full w-full" />
    <img src="/blood-start.jpg" alt="" draggable={false} className="dfx-zero-start" />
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
