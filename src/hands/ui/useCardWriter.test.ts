import { describe, expect, it, jest } from '@jest/globals';
import { act, renderHook } from '@testing-library/react-native';

import type { Card } from '../cards';
import { formatCards, parseCards } from '../exactCards';
import { useCardWriter } from './useCardWriter';

const HOLE = parseCards('AsKs');

/** A page showing `board`, whose writes the test shows by rerendering. */
async function page(board: string) {
  const write = jest.fn<(hole: readonly Card[], board: readonly Card[]) => void>();
  const view = await renderHook(
    ({ shown }: { shown: string }) => useCardWriter(HOLE, parseCards(shown), 5, write),
    { initialProps: { shown: board } },
  );
  return {
    /** Writes `next` as a change from the board on screen. */
    change: (next: string) => act(() => view.result.current(HOLE, parseCards(next))),
    show: (shown: string) => view.rerender({ shown }),
    written: () => formatCards(write.mock.calls.at(-1)![1]),
  };
}

describe('useCardWriter', () => {
  it('keeps two additions made before the page shows the first', async () => {
    const { change, written } = await page('2c3d');
    await change('2c3dTh');
    await change('2c3d9h');
    expect(written()).toBe('2c3dTh9h');
  });

  it('keeps a removal and an addition made in either order before the page shows them', async () => {
    const first = await page('2c3d9h');
    await first.change('2c3d');
    await first.change('2c3d9hTh');
    expect(first.written()).toBe('2c3dTh');
    const second = await page('2c3d9h');
    await second.change('2c3d9hTh');
    await second.change('2c3d');
    expect(second.written()).toBe('2c3dTh');
  });

  it('keeps a removal after the page has shown the cards it took from', async () => {
    const { change, show, written } = await page('2c3d');
    await change('2c3dTh');
    await change('2c3d9h');
    await show('2c3dTh9h');
    await change('2c3dTh');
    await show('2c3dTh');
    await change('2c3dTh8h');
    expect(written()).toBe('2c3dTh8h');
  });

  it('keeps the second of two additions when the page shows only the first', async () => {
    const { change, show, written } = await page('2c3d');
    await change('2c3dTh');
    await change('2c3d9h');
    await show('2c3dTh');
    await change('2c3dTh8h');
    expect(written()).toBe('2c3dTh9h8h');
  });

  it('starts from the screen once the page shows cards set another way', async () => {
    const { change, show, written } = await page('2c3d');
    await change('2c3dTh');
    await show('2c3d4s');
    await change('2c3d4s8h');
    expect(written()).toBe('2c3d4s8h');
  });
});
