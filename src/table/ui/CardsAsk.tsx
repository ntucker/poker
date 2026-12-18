import { useState } from 'react';
import { View } from 'react-native';

import { rankText, type Card, type Rank, type Suit } from '../../hands/cards';
import { formatCards, holds } from '../../hands/exactCards';
import { pickedHand, type Pick } from '../../hands/pick';
import { CardPicker, SuitKeys } from '../../ui/CardPicker';
import { SectionLabel } from '../../ui/SectionLabel';

export interface CardsAskProps {
  /** The player's ranks and whether they share a suit, from before the flop. */
  readonly pick: Pick;
  /** The exact cards picked so far. */
  readonly hole: readonly Card[];
  readonly board: readonly Card[];
  /** The board cards the street has. */
  readonly boardLength: number;
  /** The exact cards and board with one more card picked. */
  readonly onCards: (hole: readonly Card[], board: readonly Card[]) => void;
}

/**
 * Asks for the next card the street's answer needs: the suits of the player's two cards when
 * their ranks are known (the ranks and "same suit or not" stay as picked), else the exact cards,
 * then each board card. Nothing once every card is in.
 */
export function CardsAsk({ pick, hole, board, boardLength, onCards }: CardsAskProps) {
  const ranks = pickedHand(pick);
  const taken = [...hole, ...board];
  if (hole.length < 2 && ranks) {
    return (
      <SuitsAsk
        key={formatCards(taken)}
        ranks={[ranks.high, ranks.low]}
        suited={ranks.suited}
        taken={board}
        onSuits={(cards) => onCards(cards, board)}
      />
    );
  }
  const prompt = nextPrompt(hole.length, board.length, boardLength);
  if (!prompt) return null;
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

function nextPrompt(holeCards: number, boardCards: number, most: number): string | undefined {
  if (holeCards < 2) return 'Pick your two cards';
  if (boardCards >= most) return undefined;
  if (boardCards < 3) return 'Pick the flop';
  return boardCards === 3 ? 'Add the turn card' : 'Add the river card';
}

interface SuitsAskProps {
  /** The high rank, then the low one. */
  readonly ranks: readonly [Rank, Rank];
  readonly suited: boolean;
  /** Board cards already down: those cards can't be the player's. */
  readonly taken: readonly Card[];
  readonly onSuits: (hole: readonly [Card, Card]) => void;
}

/** The suits of two cards whose ranks are known: one tap when suited, one per card when not. */
function SuitsAsk({ ranks: [high, low], suited, taken, onSuits }: SuitsAskProps) {
  const [first, setFirst] = useState<Suit>();
  const free = (rank: Rank, suit: Suit) => !holds(taken, { rank, suit });
  if (suited) {
    return (
      <View>
        <SectionLabel>Which suit are your cards?</SectionLabel>
        <SuitKeys
          rank={undefined}
          disabled={(suit) => !free(high, suit) || !free(low, suit)}
          onPick={(suit) =>
            onSuits([
              { rank: high, suit },
              { rank: low, suit },
            ])
          }
        />
      </View>
    );
  }
  const rank = first ? low : high;
  return (
    <View>
      <SectionLabel>{`Suit of your ${rankText(rank)}`}</SectionLabel>
      <SuitKeys
        rank={rank}
        // Not suited: the second card's suit differs from the first's (a pair's always does).
        disabled={(suit) => !free(rank, suit) || suit === first}
        onPick={(suit) =>
          first
            ? onSuits([
                { rank: high, suit: first },
                { rank: low, suit },
              ])
            : setFirst(suit)
        }
      />
    </View>
  );
}
