import { useRouter } from 'expo-router';

import type { Card } from '../../hands/cards';
import type { JudgedTable } from '../../opponents/traits';
import type { PlayedTable } from '../../table/hand';
import { CardsAsk } from '../../table/ui/CardsAsk';
import type { TableView } from '../../table/ui/tableParams';
import { Note } from '../../ui/Note';
import { YesNoQuestion } from '../../ui/YesNoQuestion';
import { walkedBetAnswer } from '../river';
import { spotOf } from '../spot';
import { BetAnswerPanel } from './BetAnswerPanel';
import { DrawBetAnswer } from './DrawBetAnswer';
import { useShowdown } from './useShowdown';
import { NO_ADVICE_WORDS } from './wording';

export interface WalkedTurnProps {
  /** The saved table: a stand-in has no walk to read. */
  readonly table: PlayedTable & JudgedTable;
  readonly view: TableView;
  /** Whether the player tapped an empty board slot: the picker shows though no answer needs it. */
  readonly fill: boolean;
  readonly onCards: (hole: readonly Card[], board: readonly Card[]) => void;
}

/**
 * The player's turn after the flop in a walked hand: the outs answer for a flop or turn bet, and
 * the river answer when the walk shows a big bet from the one other player still in, each asking
 * only for the cards and the pot; else one line saying what has no answer yet. Nothing on another
 * seat's turn.
 */
export function WalkedTurn({ table, view, fill, onCards }: WalkedTurnProps) {
  const router = useRouter();
  const overHalf = yesOrNo(view.turn.overHalf);
  // An all-in bet asks "More than half the pot?", and the question stays so a wrong tap can be
  // changed; the answer then picks the spot.
  const asked = spotOf(table.hand, table, undefined);
  const asksOverHalf = asked?.kind === 'askOverHalf';
  const spot = asksOverHalf && overHalf ? spotOf(table.hand, table, overHalf) : asked;
  const showdown = useShowdown(view.hole, view.board);
  const riverBet = spot?.kind === 'riverBet' ? spot : undefined;
  return (
    <>
      {asksOverHalf && (
        <YesNoQuestion
          question="More than half the pot?"
          yes="Yes"
          no="No"
          value={overHalf}
          onChange={(answer) => router.setParams({ overHalf: answer })}
        />
      )}
      {spot?.kind === 'noAdvice' && <Note>{NO_ADVICE_WORDS[spot.why]}</Note>}
      {spot?.kind === 'drawBet' && <DrawBetAnswer bet={spot.bet} view={view} onCards={onCards} />}
      {riverBet && showdown && (
        <BetAnswerPanel
          answer={walkedBetAnswer(view.turn.pot, showdown, riverBet.bettor, table)}
          bettor={riverBet.bettor}
        />
      )}
      {/* The answers ask for the cards they need; elsewhere, only a tapped slot does. */}
      {(riverBet ? !showdown : fill && spot?.kind !== 'drawBet') && (
        <CardsAsk {...view} onCards={onCards} />
      )}
    </>
  );
}

function yesOrNo(param: string | undefined): 'yes' | 'no' | undefined {
  return param === 'yes' || param === 'no' ? param : undefined;
}
