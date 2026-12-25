import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';

import type { Card } from '../cards';
import { formatCards, parseCards } from '../exactCards';
import { NextCardPicker } from './NextCardPicker';

// The camera needs native modules Jest doesn't have. The stand-in keeps its `onRead`, so a test
// can deliver reads.
const mockCamera: { onRead?: (cards: readonly Card[]) => void; hint?: string; opened: number } = {
  opened: 0,
};
jest.mock('../../vision/ui/CardCamera', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    CardCamera: ({ onRead, hint }: { onRead: (cards: readonly Card[]) => void; hint: string }) => {
      Object.assign(mockCamera, { onRead, hint });
      useEffect(() => {
        mockCamera.opened++;
      }, []);
      return null;
    },
  };
});

const HOLE = parseCards('AsKs');

function picker(board: string) {
  return <NextCardPicker hole={HOLE} board={parseCards(board)} boardCards={4} onCards={() => {}} />;
}

describe('NextCardPicker', () => {
  it('closes the camera once every card is in, and leaves it closed when one is put back', async () => {
    const { rerender } = await render(picker('2c3d4h'));
    const camera = () => screen.queryByRole('switch', { name: 'Read cards with the camera' });
    await fireEvent.press(camera()!);
    expect(camera()).toBeChecked();
    await rerender(picker('2c3d4h5s'));
    expect(camera()).toBeNull();
    await rerender(picker('2c3d4h'));
    expect(camera()).not.toBeChecked();
  });

  it('leaves a card put back out of later camera reads, until the camera reopens', async () => {
    const onCards = jest.fn<(hole: readonly Card[], board: readonly Card[]) => void>();
    const picker = (board: string) => (
      <NextCardPicker hole={HOLE} board={parseCards(board)} boardCards={5} onCards={onCards} />
    );
    const view = await render(picker('2c3d9h'));
    const camera = () => screen.getByRole('switch', { name: 'Read cards with the camera' });
    await fireEvent.press(camera());
    // The nine goes back by hand, then a late read sees it again, and another card.
    await view.rerender(picker('2c3d'));
    mockCamera.onRead!(parseCards('9hTh'));
    expect(formatCards(onCards.mock.calls.at(-1)![1])).toBe('2c3dTh');
    // A read of only cards it leaves out writes nothing.
    const writes = onCards.mock.calls.length;
    mockCamera.onRead!(parseCards('9h'));
    expect(onCards).toHaveBeenCalledTimes(writes);
    await fireEvent.press(camera());
    await fireEvent.press(camera());
    mockCamera.onRead!(parseCards('9h'));
    expect(formatCards(onCards.mock.calls.at(-1)![1])).toBe('2c3d9h');
  });

  it('asks for the player’s cards alone first, then the board, in separate sessions', async () => {
    const picker = (hole: string) => (
      <NextCardPicker hole={parseCards(hole)} board={[]} boardCards={5} onCards={jest.fn()} />
    );
    const view = await render(picker('As'));
    await fireEvent.press(screen.getByRole('switch', { name: 'Read cards with the camera' }));
    expect(mockCamera.hint).toBe('Hold only your cards close');
    const opened = mockCamera.opened;
    await view.rerender(picker('AsKs'));
    expect(mockCamera.hint).toBe('Hold each board card close');
    // A new camera session: looks made for the hand don't carry over to the board.
    expect(mockCamera.opened).toBe(opened + 1);
    await view.rerender(picker('As'));
    expect(mockCamera.opened).toBe(opened + 2);
  });

  it('fills only the hand from a look made for it, then reads the board card again', async () => {
    const onCards = jest.fn<(hole: readonly Card[], board: readonly Card[]) => void>();
    const picker = (hole: string) => (
      <NextCardPicker hole={parseCards(hole)} board={[]} boardCards={5} onCards={onCards} />
    );
    const view = await render(picker(''));
    await fireEvent.press(screen.getByRole('switch', { name: 'Read cards with the camera' }));
    mockCamera.onRead!(parseCards('AsKs2c'));
    const [hole, board] = onCards.mock.calls.at(-1)!;
    expect([formatCards(hole), formatCards(board)]).toEqual(['AsKs', '']);
    await view.rerender(picker('AsKs'));
    mockCamera.onRead!(parseCards('2c'));
    expect(formatCards(onCards.mock.calls.at(-1)![1])).toBe('2c');
  });

  it('fills only the one free hand slot from a look made for the hand', async () => {
    const onCards = jest.fn<(hole: readonly Card[], board: readonly Card[]) => void>();
    await render(
      <NextCardPicker hole={parseCards('As')} board={[]} boardCards={5} onCards={onCards} />,
    );
    await fireEvent.press(screen.getByRole('switch', { name: 'Read cards with the camera' }));
    mockCamera.onRead!(parseCards('Ks2c'));
    const [hole, board] = onCards.mock.calls.at(-1)!;
    expect([formatCards(hole), formatCards(board)]).toEqual(['AsKs', '']);
  });
});
