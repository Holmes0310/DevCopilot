export interface WorkbenchLayout { sidebar: number; chat: number }
export const DEFAULT_WORKBENCH_LAYOUT: WorkbenchLayout = { sidebar: 300, chat: 50 };
export const COLLAPSED_SIDEBAR_WIDTH = 64;
export const DIVIDER_WIDTH = 8;
export const SIDEBAR_BREAKPOINT = 1040;
export const SINGLE_PANE_BREAKPOINT = 880;

export function constrainWorkbench(layout: WorkbenchLayout, width: number, collapsed = false): WorkbenchLayout {
  const sidebar = Number.isFinite(layout.sidebar) ? layout.sidebar : DEFAULT_WORKBENCH_LAYOUT.sidebar;
  const chat = Number.isFinite(layout.chat) ? layout.chat : DEFAULT_WORKBENCH_LAYOUT.chat;
  const sidebarMax = width > SIDEBAR_BREAKPOINT ? Math.min(360, width - 16 - 320 - 360) : 360;
  const safeSidebar = Math.max(176, Math.min(sidebarMax, sidebar));
  if (width <= SINGLE_PANE_BREAKPOINT) return { sidebar: safeSidebar, chat: Math.max(20, Math.min(80, chat)) };
  const available = width - (width > SIDEBAR_BREAKPOINT ? (collapsed ? COLLAPSED_SIDEBAR_WIDTH : safeSidebar) + 2 * DIVIDER_WIDTH : DIVIDER_WIDTH);
  const min = Math.max(20, 320 / available * 100);
  const max = Math.min(80, (available - 360) / available * 100);
  return { sidebar: safeSidebar, chat: Math.max(min, Math.min(max, chat)) };
}

export function dragWorkbench(layout: WorkbenchLayout, divider: 'sidebar' | 'chat', x: number, width: number, collapsed = false): WorkbenchLayout {
  if (divider === 'sidebar') return constrainWorkbench({ ...layout, sidebar: x - DIVIDER_WIDTH / 2 }, width, collapsed);
  const offset = width > SIDEBAR_BREAKPOINT ? (collapsed ? COLLAPSED_SIDEBAR_WIDTH : layout.sidebar) + DIVIDER_WIDTH : 0;
  const available = width - offset - DIVIDER_WIDTH;
  return constrainWorkbench({ ...layout, chat: (x - offset - DIVIDER_WIDTH / 2) / available * 100 }, width, collapsed);
}
