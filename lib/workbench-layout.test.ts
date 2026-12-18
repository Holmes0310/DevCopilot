import { describe, expect, it } from 'vitest';
import { DEFAULT_WORKBENCH_LAYOUT, constrainWorkbench, dragWorkbench } from './workbench-layout';

describe('three-column resizing constraints', () => {
  it('keeps chat and output usable when either divider is dragged to an edge', () => {
    for (const divider of ['sidebar', 'chat'] as const) {
      for (const x of [-100, 0, 10000]) {
        const layout = dragWorkbench(DEFAULT_WORKBENCH_LAYOUT, divider, x, 1200);
        const available = 1200 - layout.sidebar - 16;
        expect(layout.sidebar).toBeGreaterThanOrEqual(176);
        expect(layout.sidebar).toBeLessThanOrEqual(360);
        expect(available * layout.chat / 100).toBeGreaterThanOrEqual(320 - 0.001);
        expect(available * (100 - layout.chat) / 100).toBeGreaterThanOrEqual(360 - 0.001);
      }
    }
  });
  it('measures the second divider relative to the chat region rather than the page edge', () => {
    const width = 1600, sidebar = 240, available = width - sidebar - 16;
    const x = sidebar + 8 + available * 0.5 + 4;
    expect(dragWorkbench({ sidebar, chat: 60 }, 'chat', x, width).chat).toBeCloseTo(50);
  });
  it('ignores the drawer width when resizing the two visible panes on narrower screens', () => {
    const width = 1000;
    expect(dragWorkbench({ sidebar: 240, chat: 60 }, 'chat', (width - 8) * 0.5 + 4, width).chat).toBeCloseTo(50);
  });
  it('recovers from invalid saved preferences and keeps a valid layout after resizing the window', () => {
    const recovered = constrainWorkbench({ sidebar: NaN, chat: Infinity }, 1680);
    expect(Number.isFinite(recovered.sidebar + recovered.chat)).toBe(true);
    const smaller = constrainWorkbench({ sidebar: 360, chat: 80 }, 1050);
    expect((1050 - smaller.sidebar - 16) * (100 - smaller.chat) / 100).toBeGreaterThanOrEqual(360 - 0.001);
  });
  it('uses the collapsed rail width when dragging the conversation divider', () => {
    const width = 1400, available = width - 64 - 16;
    const layout = dragWorkbench({ sidebar: 280, chat: 60 }, 'chat', 64 + 8 + available / 2 + 4, width, true);
    expect(layout.chat).toBeCloseTo(50);
    expect(layout.sidebar).toBe(280);
    for (const x of [-1000, 10000]) {
      const edge = dragWorkbench(layout, 'chat', x, width, true);
      expect(available * edge.chat / 100).toBeGreaterThanOrEqual(320 - 0.001);
      expect(available * (100 - edge.chat) / 100).toBeGreaterThanOrEqual(360 - 0.001);
    }
  });

});
