import type { Card } from '../../hands/cards';
import { dealOf } from '../../hands/exactCards';
import { unseenWith } from '../../outs/draws';
import { DrawPrice, OutsFound } from '../../outs/ui/DrawPrice';
import { BOARD_LENGTH } from '../../table/hand';
import { CardsAsk } from '../../table/ui/CardsAsk';
import type { TableView } from '../../table/ui/tableParams';
import { Note } from '../../ui/Note';
import { drawHeld } from '../draw';
import type { DrawBet } from '../spot';
import { NO_ADVICE_WORDS } from './wording';

export interface DrawBetAnswerProps {
  readonly bet: DrawBet;
  readonly view: TableView;
  readonly onCards: (hole: readonly Card[], board: readonly Card[]) => void;
}

/**
 * A bet on the flop or the turn: the cards it needs, then, for a straight or flush draw, the
 * outs and the pot that calls them, as on My hand; for any other hand, one line.
 */
export function DrawBetAnswer({ bet, view, onCards }: DrawBetAnswerProps) {
  const deal = dealOf(view.hole, view.board, [BOARD_LENGTH[view.street]]);
  if (!deal) return <CardsAsk {...view} onCards={onCards} />;
  const held = drawHeld(deal);
  if (held.kind === 'noAdvice') return <Note>{NO_ADVICE_WORDS[held.why]}</Note>;
  // The answer leads, above the outs: at a phone's height the cards would push it out of view.
  return (
    <>
      <DrawPrice
        groups={held.groups}
        unseen={unseenWith(deal.board.length)}
        pot={view.turn.pot}
        start={bet.start}
        cards={bet.cards}
        maySeeBoth={bet.cards === undefined}
        // At a table the hand may already win without improving; and once no one can bet
        // again, no one behind can raise.
        conditions={{ improve: true, behind: bet.behind && bet.cards !== 2 }}
      />
      <OutsFound groups={held.groups} />
    </>
  );
}
