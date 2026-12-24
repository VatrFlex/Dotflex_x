export const MENU_WIDTH = 540;
export const SYSTEM_PANEL_GAP = 8;

export function startMenuDimensions(viewport: number, systemItems: boolean, vertical: boolean, preferredWidth = MENU_WIDTH) {
  const beside = systemItems && !vertical && viewport >= 650;
  const panelWidth = beside ? Math.min(220, Math.max(170, viewport - 390)) : 0;
  const startWidth = Math.min(Math.max(320, Math.min(900, preferredWidth)), Math.max(1, viewport - 16 - (beside ? panelWidth + SYSTEM_PANEL_GAP : 0)));
  const width = startWidth + (beside ? panelWidth + SYSTEM_PANEL_GAP : 0);
  return { beside, panelWidth, startWidth, width, margin: 8, centerOffset: beside ? -(panelWidth + SYSTEM_PANEL_GAP) / 2 : 0 };
}
