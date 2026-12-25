import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { parseCards } from '../../hands/exactCards';
import { parsePick } from '../../hands/pick';
import { CardsAsk } from './CardsAsk';

// The camera needs native modules Jest doesn't have; these tests pick cards by hand.
jest.mock('../../vision/ui/CardCamera', () => ({ CardCamera: () => null }));

const NONE = parseCards(undefined);

describe('CardsAsk', () => {
  it('asks the suit once for suited cards, leaving out suits the board holds', async () => {
    const onCards = jest.fn();
    const board = parseCards('Kh9c2d');
    await render(
      <CardsAsk
        pick={parsePick('98s')}
        hole={NONE}
        board={board}
        street="flop"
        onCards={onCards}
      />,
    );
    expect(screen.getByText('Which suit are your cards?')).toBeTruthy();
    // The 9 of clubs is on the board, so the cards can't both be clubs.
    expect(screen.getByLabelText('clubs')).toBeDisabled();
    await fireEvent.press(screen.getByLabelText('hearts'));
    expect(onCards).toHaveBeenCalledWith(parseCards('9h8h'), board);
  });

  it('asks each card of an unsuited hand in turn, and the second suit differs', async () => {
    const onCards = jest.fn();
    await render(
      <CardsAsk pick={parsePick('98o')} hole={NONE} board={NONE} street="flop" onCards={onCards} />,
    );
    expect(screen.getByText('Suit of your 9')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('9 of spades'));
    expect(screen.getByText('Suit of your 8')).toBeTruthy();
    expect(screen.getByLabelText('8 of spades')).toBeDisabled();
    await fireEvent.press(screen.getByLabelText('8 of diamonds'));
    expect(onCards).toHaveBeenCalledWith(parseCards('9s8d'), NONE);
  });

  it('then asks the board cards the street has, and nothing once they are in', async () => {
    const hole = parseCards('9h8h');
    const { rerender } = await render(
      <CardsAsk
        pick={parsePick('98s')}
        hole={hole}
        board={parseCards('Kh7h2c')}
        street="turn"
        onCards={jest.fn()}
      />,
    );
    expect(screen.getByText('Add the turn card')).toBeTruthy();
    await rerender(
      <CardsAsk
        pick={parsePick('98s')}
        hole={hole}
        board={parseCards('Kh7h2c4d')}
        street="turn"
        onCards={jest.fn()}
      />,
    );
    expect(screen.queryByText('Add the river card')).toBeNull();
    expect(screen.toJSON()).toBeNull();
  });
});
