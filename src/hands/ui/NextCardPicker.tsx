import { Pressable } from '@reactive/silk-native';
import { useLayoutEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useBrand } from '../../theme/useBrand';
import { CardPicker } from '../../ui/CardPicker';
import { CameraIcon } from '../../ui/icons';
import { SectionLabel } from '../../ui/SectionLabel';
import { CardCamera } from '../../vision/ui/CardCamera';
import type { Card } from '../cards';
import { dealt, formatCards } from '../exactCards';

type DealtCards = [hole: readonly Card[], board: readonly Card[]];

/** The flop's card count: the board's first cards come down together. */
export const FLOP = 3;

export interface NextCardPickerProps {
  /** The player's exact cards picked so far. */
  readonly hole: readonly Card[];
  readonly board: readonly Card[];
  /** The most board cards to ask for. */
  readonly boardCards: number;
  /** The cards with the picked ones added: the player's two first, then the board. */
  readonly onCards: (hole: readonly Card[], board: readonly Card[]) => void;
}

/**
 * The prompt and picker for the next exact card; nothing once every card is in. The camera can
 * read the cards instead: the first two it reads are the player's and the rest the board, so it
 * is shown the player's cards first.
 */
export function NextCardPicker({ hole, board, boardCards, onCards }: NextCardPickerProps) {
  const prompt = pickPrompt(hole.length, board.length, boardCards);
  // Unmounted once every card is in, so the camera closes with it and stays closed when a card
  // is put back: reopening on its own could read the misread card straight back.
  if (!prompt) return null;
  return (
    <CardAsk prompt={prompt} hole={hole} board={board} boardCards={boardCards} onCards={onCards} />
  );
}

const shownCards = (hole: readonly Card[], board: readonly Card[]) =>
  `${formatCards(hole)}/${formatCards(board)}`;

function CardAsk({
  prompt,
  hole,
  board,
  boardCards,
  onCards,
}: NextCardPickerProps & { readonly prompt: string }) {
  const [watching, setWatching] = useState(false);
  const taken = [...hole, ...board];
  // A pick and a camera read, or two reads, can land before the page shows the first: each adds
  // to the deal the last one made, not to the cards on screen, so neither is lost.
  // Once the page shows a deal it didn't get from here (a card put back by hand), that is the base
  // again. Checked as each render commits, so a pick right after a put-back already sees it.
  const pending = useRef<{ deal: DealtCards; sent: Set<string> }>(undefined);
  const shown = shownCards(hole, board);
  useLayoutEffect(() => {
    if (!pending.current?.sent.has(shown)) pending.current = undefined;
  }, [shown]);
  const add = (cards: readonly Card[]) => {
    const [fromHole, fromBoard] = pending.current?.deal ?? [hole, board];
    const deal = dealt(fromHole, fromBoard, cards, boardCards);
    const sent = pending.current?.sent ?? new Set();
    pending.current = { deal, sent: sent.add(shownCards(...deal)) };
    onCards(...deal);
  };
  return (
    <View>
      <View style={styles.prompt}>
        <SectionLabel>{prompt}</SectionLabel>
        <CameraToggle on={watching} onChange={setWatching} />
      </View>
      {watching && (
        // A card put back by hand isn't read again while the camera stays open.
        <CardCamera onRead={add} />
      )}
      {/* Keyed by the cards, so a rank picked for one slot doesn't carry over to another. */}
      <CardPicker key={formatCards(taken)} taken={taken} onPick={(card) => add([card])} />
    </View>
  );
}

function CameraToggle({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  const brand = useBrand();
  return (
    <Pressable
      role="switch"
      aria-label="Read cards with the camera"
      aria-checked={on}
      onPress={() => onChange(!on)}
      style={[styles.toggle, on && { backgroundColor: brand('accent') }]}
    >
      <CameraIcon color={brand(on ? 'onAccent' : 'text')} />
    </Pressable>
  );
}

/** What to pick next, or nothing once the board is down. */
function pickPrompt(holeCount: number, boardCount: number, most: number): string | undefined {
  if (holeCount < 2) return 'Pick your two cards';
  // Only a link can hold more cards than this: the cards show, to be put back.
  if (holeCount > 2 || boardCount >= most) return undefined;
  if (boardCount < FLOP) return 'Pick the flop';
  return boardCount === FLOP ? 'Add the turn card' : 'Add the river card';
}

const styles = StyleSheet.create({
  prompt: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  toggle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
