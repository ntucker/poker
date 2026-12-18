import { View } from 'react-native';

import { CardPicker } from '../../ui/CardPicker';
import { SectionLabel } from '../../ui/SectionLabel';
import type { Card } from '../cards';
import { formatCards } from '../exactCards';

/** The flop's card count: the board's first cards come down together. */
export const FLOP = 3;

export interface NextCardPickerProps {
  /** The player's exact cards picked so far. */
  readonly hole: readonly Card[];
  readonly board: readonly Card[];
  /** The most board cards to ask for. */
  readonly boardCards: number;
  /** The cards with the picked one added: the player's two first, then the board. */
  readonly onCards: (hole: readonly Card[], board: readonly Card[]) => void;
}

/** The prompt and picker for the next exact card; nothing once every card is in. */
export function NextCardPicker({ hole, board, boardCards, onCards }: NextCardPickerProps) {
  const prompt = pickPrompt(hole.length, board.length, boardCards);
  if (!prompt) return null;
  const taken = [...hole, ...board];
  return (
    <View>
      <SectionLabel>{prompt}</SectionLabel>
      {/* Keyed by the cards, so a rank picked for one slot doesn't carry over to another. */}
      <CardPicker
        key={formatCards(taken)}
        taken={taken}
        onPick={(card) =>
          hole.length < 2 ? onCards([...hole, card], board) : onCards(hole, [...board, card])
        }
      />
    </View>
  );
}

/** What to pick next, or nothing once the board is down. */
function pickPrompt(holeCards: number, boardCards: number, most: number): string | undefined {
  if (holeCards < 2) return 'Pick your two cards';
  // Only a link can hold more cards than this: the cards show, to be put back.
  if (holeCards > 2 || boardCards >= most) return undefined;
  if (boardCards < FLOP) return 'Pick the flop';
  return boardCards === FLOP ? 'Add the turn card' : 'Add the river card';
}
