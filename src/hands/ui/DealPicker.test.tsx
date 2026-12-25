import { describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { Card } from '../cards';
import { formatCards, parseCards } from '../exactCards';
import { DealPicker } from './DealPicker';

// The camera needs native modules Jest doesn't have. The stand-in keeps its `onRead`, so a test
// can deliver reads.
const mockCamera: { onRead?: (cards: readonly Card[]) => void } = {};
jest.mock('../../vision/ui/CardCamera', () => ({
  CardCamera: ({ onRead }: { onRead: (cards: readonly Card[]) => void }) => {
    mockCamera.onRead = onRead;
    return null;
  },
}));

// The page's params aren't used: the test passes the cards in and reads what is written.
jest.mock('expo-router', () => ({ useRouter: jest.fn() }));
jest.mock('../../navigation/useSearchParam', () => ({ useSearchParam: jest.fn() }));

describe('DealPicker', () => {
  it.each([
    ['put back first', true],
    ['read first', false],
  ])('keeps a card put back and a camera read that land together (%s)', async (_, backFirst) => {
    const setCards = jest.fn<(hole: readonly Card[], board: readonly Card[]) => void>();
    await render(
      <DealPicker
        hole={parseCards('AsKs')}
        board={parseCards('2c3d9h')}
        setCards={setCards}
        boardCards={5}
      />,
    );
    await fireEvent.press(screen.getByRole('switch', { name: 'Read cards with the camera' }));
    const putBack = () => fireEvent.press(screen.getByLabelText('Put back the 9 of hearts'));
    const read = () => mockCamera.onRead!(parseCards('Th'));
    // Both before the page shows either.
    await act(async () => {
      if (backFirst) await putBack();
      read();
      if (!backFirst) await putBack();
    });
    expect(formatCards(setCards.mock.calls.at(-1)![1])).toBe('2c3dTh');
  });

  it('fills the slot a put-back freed with a read that lands before the page shows it', async () => {
    const setCards = jest.fn<(hole: readonly Card[], board: readonly Card[]) => void>();
    await render(
      <DealPicker
        hole={parseCards('AsKs')}
        board={parseCards('2c3d9h')}
        setCards={setCards}
        boardCards={4}
      />,
    );
    await fireEvent.press(screen.getByRole('switch', { name: 'Read cards with the camera' }));
    await act(async () => {
      await fireEvent.press(screen.getByLabelText('Put back the 9 of hearts'));
      mockCamera.onRead!(parseCards('Th8h'));
    });
    expect(formatCards(setCards.mock.calls.at(-1)![1])).toBe('2c3dTh8h');
  });
});
