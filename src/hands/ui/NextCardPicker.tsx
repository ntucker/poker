import { Pressable } from '@reactive/silk-native';
import { useLayoutEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useBrand } from '../../theme/useBrand';
import { CardPicker } from '../../ui/CardPicker';
import { CameraIcon } from '../../ui/icons';
import { SectionLabel } from '../../ui/SectionLabel';
import { CardCamera } from '../../vision/ui/CardCamera';
import type { Card } from '../cards';
import { dealt, formatCards, holds, parseCards } from '../exactCards';

/** The flop's card count: the board's first cards come down together. */
export const FLOP = 3;

export interface NextCardPickerProps {
  /** The player's exact cards picked so far. */
  readonly hole: readonly Card[];
  readonly board: readonly Card[];
  /** The most board cards to ask for. */
  readonly boardCards: number;
  /**
   * The cards with the picked ones added: the player's two first, then the board. The hand can
   * come past two and the board past `boardCards`: the page writes them with `useCardWriter`,
   * which applies the limits.
   */
  readonly onCards: (hole: readonly Card[], board: readonly Card[]) => void;
}

/**
 * The prompt and picker for the next exact card; nothing once every card is in. The camera can
 * read the cards instead: while the player's cards are missing it asks to be shown only those,
 * and what it reads fills them; then it reads the board.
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

function CardAsk({
  prompt,
  hole,
  board,
  boardCards,
  onCards,
}: NextCardPickerProps & { readonly prompt: string }) {
  const [watching, setWatching] = useState(false);
  const taken = [...hole, ...board];
  // No limits here: a card put back just before may have freed a slot the screen doesn't show
  // yet, and the page's card writer applies the limits to the latest cards.
  const readingHand = hole.length < 2;
  const add = (cards: readonly Card[]) => onCards(...dealt(hole, board, cards, Infinity));
  // Every card on screen since the camera was turned on, including ones since put back. The camera
  // offers every steady card with each look, so its reads leave these out: the cards already in,
  // and a card put back as misread, until the camera is turned off and on (moving between hand
  // and board keeps them). A pick by hand can still bring one back. Going back a street forgets
  // the cards it took off: they weren't put back as misread.
  const shownWhileWatching = useRef<readonly Card[]>([]);
  const last = useRef<{ boardCards: number; board: readonly Card[] }>({ boardCards, board });
  const takenKey = formatCards(taken);
  const boardKey = formatCards(board);
  useLayoutEffect(() => {
    const now = parseCards(takenKey);
    const before = last.current;
    last.current = { boardCards, board: parseCards(boardKey) };
    // Only board cards past the new limit come off with the street; any other missing card was
    // put back.
    const trimmed =
      boardCards < before.boardCards
        ? before.board.slice(boardCards).filter((card) => !holds(now, card))
        : [];
    const seen = shownWhileWatching.current.filter((card) => !holds(trimmed, card));
    shownWhileWatching.current = [...seen, ...now.filter((card) => !holds(seen, card))];
  }, [takenKey, boardKey, boardCards]);
  const watch = (on: boolean) => {
    if (on) shownWhileWatching.current = taken;
    setWatching(on);
  };
  const read = (cards: readonly Card[]) => {
    const fresh = cards.filter((card) => !holds(shownWhileWatching.current, card));
    // The camera can't tell a hand card from a board card: the player shows it only their own
    // while it reads the hand. A look then fills the hand alone, so a stray extra card doesn't go
    // on the board; it can be read again in the board's session.
    if (fresh.length === 0) return;
    // Every card of a hand look goes to the hand: the writer keeps the ones with a free slot.
    if (readingHand) onCards([...hole, ...fresh], board);
    else add(fresh);
  };
  return (
    <View>
      <View style={styles.prompt}>
        <SectionLabel>{prompt}</SectionLabel>
        <CameraToggle on={watching} onChange={watch} />
      </View>
      {watching && (
        // It reads the player's two cards, then the board, asking for each. Keyed by which, so a
        // look made for the hand can't land on the board, nor a board look in the hand.
        <CardCamera
          key={readingHand ? 'hand' : 'board'}
          onRead={read}
          hint={readingHand ? 'Hold only your cards close' : 'Hold each board card close'}
        />
      )}
      {/* Keyed by the cards, so a rank picked for one slot doesn't carry over to another. */}
      <CardPicker key={takenKey} taken={taken} onPick={(card) => add([card])} />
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
