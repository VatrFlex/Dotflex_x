import { useEffect, useRef, useState } from "react";

/** The Start mark: a still X_X; pressing the button shows ^_^ and « NYA <3 » for a moment. */
export function StartSoundGlyph() {
  const root = useRef<SVGSVGElement>(null);
  const [happy, setHappy] = useState(false);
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
    <svg ref={root} viewBox="0 0 60 60" aria-hidden="true" className="pointer-events-none block h-full w-full overflow-visible" style={{ color: "var(--lb-text)" }}>
      {happy ? (
        <>
          <path d="M7 35L17 24L27 35M33 35L43 24L53 35" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
          <text x="30" y="15" textAnchor="middle" fontSize="13" fontWeight="800" fill="currentColor">NYA &lt;3</text>
        </>
      ) : (
        <path d="M5 19H11L17 27L23 19H29L20 31L29 43H23L17 35L11 43H5L14 31ZM32 19H38L44 27L50 19H56L47 31L56 43H50L44 35L38 43H32L41 31Z" fill="currentColor" />
      )}
      <rect x="25" y="46" width="12" height="2.6" rx="1.1" fill="currentColor" />
    </svg>
  );
}
