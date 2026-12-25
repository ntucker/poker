import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';

import type { Card } from '../cards';
import { formatCards, parseCards } from '../exactCards';
import { NextCardPicker } from './NextCardPicker';

// The camera needs native modules Jest doesn't have. The stand-in keeps its `onRead`, so a test
// can deliver reads.
const mockCamera: { onRead?: (cards: readonly Card[]) => void } = {};
jest.mock('../../vision/ui/CardCamera', () => ({
  CardCamera: ({ onRead }: { onRead: (cards: readonly Card[]) => void }) => {
    mockCamera.onRead = onRead;
    return null;
  },
}));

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

  it('keeps both of two reads that land before the page shows the first', async () => {
    const onCards = jest.fn<(hole: readonly Card[], board: readonly Card[]) => void>();
    await render(
      <NextCardPicker hole={HOLE} board={parseCards('2c3d')} boardCards={5} onCards={onCards} />,
    );
    await fireEvent.press(screen.getByRole('switch', { name: 'Read cards with the camera' }));
    mockCamera.onRead!(parseCards('Th'));
    mockCamera.onRead!(parseCards('9h'));
    const [hole, board] = onCards.mock.calls.at(-1)!;
    expect(formatCards(hole)).toBe('AsKs');
    expect(formatCards(board)).toBe('2c3dTh9h');
  });

  it('adds to the cards on screen once a card has been put back', async () => {
    const onCards = jest.fn<(hole: readonly Card[], board: readonly Card[]) => void>();
    const picker = (board: string) => (
      <NextCardPicker hole={HOLE} board={parseCards(board)} boardCards={5} onCards={onCards} />
    );
    const view = await render(picker('2c3d'));
    await fireEvent.press(screen.getByRole('switch', { name: 'Read cards with the camera' }));
    mockCamera.onRead!(parseCards('Th'));
    await view.rerender(picker('2c3dTh'));
    // The ten goes back by hand.
    await view.rerender(picker('2c3d'));
    mockCamera.onRead!(parseCards('9h'));
    expect(formatCards(onCards.mock.calls.at(-1)![1])).toBe('2c3d9h');
  });

  it('keeps both of two quick reads when the page shows the first before the second', async () => {
    const onCards = jest.fn<(hole: readonly Card[], board: readonly Card[]) => void>();
    const picker = (board: string) => (
      <NextCardPicker hole={HOLE} board={parseCards(board)} boardCards={5} onCards={onCards} />
    );
    const view = await render(picker('2c3d'));
    await fireEvent.press(screen.getByRole('switch', { name: 'Read cards with the camera' }));
    mockCamera.onRead!(parseCards('Th'));
    mockCamera.onRead!(parseCards('9h'));
    await view.rerender(picker('2c3dTh'));
    mockCamera.onRead!(parseCards('8h'));
    expect(formatCards(onCards.mock.calls.at(-1)![1])).toBe('2c3dTh9h8h');
  });
});
