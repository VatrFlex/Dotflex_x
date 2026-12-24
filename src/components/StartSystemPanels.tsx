import type { CSSProperties } from "react";
import { SYSTEM_PANEL_GAP } from "../lib/startMenuLayout";
import type { MenuItem } from "./ContextMenu";

/** The column participates in the same layout as Start, so the two surfaces cannot overlap. */
export function StartSystemPanels({ width, items, onSelect }: {
  width: number;
  items: MenuItem[];
  onSelect: () => void;
}) {
  return (
    <div className="lb-start-system-column" style={{
      "--panel-width": `${width + SYSTEM_PANEL_GAP}px`,
      "--panel-content-width": `${width}px`,
    } as CSSProperties}>
      <div className="lb-start-system-list lb-menu lb-pop lb-noscroll" onWheel={(e) => e.stopPropagation()}>
        {items.map((item, index) => (
          <button key={item.id} className="lb-row lb-focus lb-start-system-item block w-full border-none bg-transparent px-2 py-1.5 text-start text-[12px] leading-snug"
            style={{ "--item-delay": `${index * 15}ms` } as CSSProperties}
            onClick={() => { onSelect(); item.onSelect?.(); }}>
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );
}
