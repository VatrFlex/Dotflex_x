/** public/space-helmet.png (the person's icon) with live eyes: X X at rest, running while sound plays, ^ ^ on press. */
export function SpaceHelmet({ singing = false, happy = false, className = "" }: { singing?: boolean; happy?: boolean; className?: string }) {
  const cross = (x: number) => `M${x - 55} 462l110 104M${x + 55} 462l-110 104`;
  return (
    <svg viewBox="0 0 944 907" aria-hidden="true" className={`dfx-helm pointer-events-none overflow-visible ${className}`}>
      <image href="/space-helmet.png" width="944" height="907" />
      <rect x="151" y="425" width="645" height="180" rx="40" fill="#05040f" />
      <svg x="165" y="430" width="617" height="170" viewBox="165 430 617 170" overflow="hidden">
        <g className={singing && !happy ? "dfx-helm-run" : "dfx-helm-eyes"} fill="none" stroke="#5fd8ff" strokeWidth="36" strokeDasharray={singing || happy ? undefined : "20 4"}>
          {happy ? <path d="M270 545l58-70 58 70M563 545l58-70 58 70" />
            : singing ? <path d={[-440, -220, 0, 220, 440, 660].map((d) => cross(250 + d)).join("")} />
            : <path d={cross(328) + cross(621)} />}
        </g>
      </svg>
    </svg>
  );
}
