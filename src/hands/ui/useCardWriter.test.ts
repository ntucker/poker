import { describe, expect, it, jest } from '@jest/globals';
import { act, renderHook } from '@testing-library/react-native';

import type { Card } from '../cards';
import { formatCards, parseCards } from '../exactCards';
import { useCardWriter } from './useCardWriter';

/** A page showing `board`, whose writes the test shows by rerendering. */
async function page(board: string, hole = 'AsKs', most = 5) {
  const write = jest.fn<(hole: readonly Card[], board: readonly Card[]) => void>();
  const view = await renderHook(
    ({ shown }: { shown: string }) =>
      useCardWriter(parseCards(hole), parseCards(shown), most, write),
    { initialProps: { shown: board } },
  );
  return {
    /** Writes `next` as a change from the board on screen. */
    change: (next: string, nextHole = hole) =>
      act(() => view.result.current.write(parseCards(nextHole), parseCards(next))),
    /** Changes the board through other params to `shows`, without showing it yet. */
    elsewhere: (shows: string) =>
      act(() =>
        view.result.current.elsewhere(
          (_, shown) => formatCards(shown) === shows,
          () => {},
        ),
      ),
    renderUnchanged: () => view.rerender({ shown: board }),
    show: (shown: string) => view.rerender({ shown }),
    writes: () => write.mock.calls.length,
    written: () => formatCards(write.mock.calls.at(-1)![1]),
    writtenHole: () => formatCards(write.mock.calls.at(-1)![0]),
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

  it('fills a slot a put-back freed before the page shows it', async () => {
    const { change, written } = await page('2c3d9h', 'AsKs', 4);
    await change('2c3d');
    // The screen still shows three board cards, so the read comes past the limit.
    await change('2c3d9hTh8h');
    expect(written()).toBe('2c3dTh8h');
  });

  it('puts back one copy of a card a link holds twice', async () => {
    const across = await page('2c3dAs');
    await across.change('2c3d');
    expect(across.written()).toBe('2c3d');
    expect(across.writtenHole()).toBe('AsKs');
    const within = await page('2c2c3d');
    await within.change('2c3d');
    expect(within.written()).toBe('2c3d');
  });

  it('drops changes from here until the page shows a change made through other params', async () => {
    const { change, elsewhere, renderUnchanged, show, writes, written } = await page('2c3d');
    await elsewhere('2c');
    await change('2c3dTh');
    // A render for something else, or cards that aren't the change's, don't show it yet.
    await renderUnchanged();
    await show('2c3d9h');
    await change('2c3d9hTh');
    expect(writes()).toBe(0);
    await show('2c');
    await change('2cTh');
    expect(written()).toBe('2cTh');
  });

  it('forgets writes still on their way when a change is made through other params', async () => {
    const { change, elsewhere, written } = await page('2c3d');
    await change('2c3d9h');
    // The change leaves the cards on screen as they are, so it is done at once.
    await elsewhere('2c3d');
    await change('2c3dTh');
    expect(written()).toBe('2c3dTh');
  });

  it('puts back the copy asked for, keeping the order of the rest', async () => {
    const { change, written } = await page('2c3d4h5s2c');
    await change('2c3d4h5s');
    expect(written()).toBe('2c3d4h5s');
  });

  describe('keeps each card in the group it was added to', () => {
    it('drops a board card read while a hand card put back is on its way', async () => {
      const { change, written, writtenHole } = await page('2c3d4h', 'AsKs');
      await change('2c3d4h', 'As');
      await change('2c3d4hTh', 'AsKs');
      expect([writtenHole(), written()]).toEqual(['As', '2c3d4h']);
    });

    it('drops a hand card read once a pick filled the hand', async () => {
      const { change, written, writtenHole } = await page('2c3d4h', 'As');
      await change('2c3d4h', 'AsKs');
      await change('2c3d4h', 'AsKh');
      expect([writtenHole(), written()]).toEqual(['AsKs', '2c3d4h']);
    });

    it('fills only the free hand slot from two hand cards read after a pick', async () => {
      const { change, written, writtenHole } = await page('2c3d4h', '');
      await change('2c3d4h', 'As');
      await change('2c3d4h', 'KsQh');
      expect([writtenHole(), written()]).toEqual(['AsKs', '2c3d4h']);
    });
  });

  it('starts from the screen once a new board limit trims the board', async () => {
    const write = jest.fn<(hole: readonly Card[], board: readonly Card[]) => void>();
    const view = await renderHook(
      ({ most }: { most: number }) =>
        useCardWriter(parseCards('AsKs'), parseCards('2c3d4h'), most, write),
      { initialProps: { most: 4 } },
    );
    // A turn card written, then back to the flop before the page shows it: the board stays 3.
    await act(() => view.result.current.write(parseCards('AsKs'), parseCards('2c3d4hTh')));
    await view.rerender({ most: 3 });
    await view.rerender({ most: 4 });
    await act(() => view.result.current.write(parseCards('AsKs'), parseCards('2c3d4h8h')));
    expect(formatCards(write.mock.calls.at(-1)![1])).toBe('2c3d4h8h');
  });

  it('writes nothing when a change leaves the cards as they are', async () => {
    const { change, writes } = await page('2c3d4h', 'AsKs');
    await change('2c3d4h', 'As');
    // A board card read while the hand looked full, after a hand card went: dropped, no write.
    await change('2c3d4hTh', 'AsKs');
    expect(writes()).toBe(1);
  });

  it('starts from the screen when the cards last written hold more board cards than the limit', async () => {
    const write = jest.fn<(hole: readonly Card[], board: readonly Card[]) => void>();
    const view = await renderHook(
      ({ board, most }: { board: string; most: number }) =>
        useCardWriter(parseCards('AsKs'), parseCards(board), most, write),
      { initialProps: { board: '2c3d', most: 4 } },
    );
    await act(() => view.result.current.write(parseCards('AsKs'), parseCards('2c3d4h')));
    await act(() => view.result.current.write(parseCards('AsKs'), parseCards('2c3dTh')));
    // Back to the flop: the page shows the first write, trimmed to three.
    await view.rerender({ board: '2c3d4h', most: 3 });
    await act(() => view.result.current.write(parseCards('AsKs'), parseCards('2c3d')));
    expect(formatCards(write.mock.calls.at(-1)![1])).toBe('2c3d');
  });
});
