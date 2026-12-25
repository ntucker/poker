import { dealOf, type Deal } from '../../hands/exactCards';
import { DealPicker, useDealParams } from '../../hands/ui/DealPicker';
import { useSearchParam } from '../../navigation/useSearchParam';
import { outsOf } from '../../outs/count';
import { unseenWith } from '../../outs/draws';
import { DrawPrice, OutsFound } from '../../outs/ui/DrawPrice';
import { CATEGORY_NAME } from '../../outs/ui/handWording';
import { Note } from '../../ui/Note';

/** The flop or the turn: the street's next card is the one priced. */
const TURN = 4;
const BOARD_LENGTHS = [3, TURN];

/** My hand: pick the cards, enter the price, and see the outs and whether to call. */
export default function MyHand() {
  const cards = useDealParams();
  const deal = dealOf(cards.hole, cards.board, BOARD_LENGTHS);
  return (
    <>
      <DealPicker {...cards} boardCards={TURN} />
      {deal && <DealAnswer deal={deal} />}
    </>
  );
}

/** A made hand, no outs, or the outs and the price that calls them. */
function DealAnswer({ deal }: { deal: Deal }) {
  const pot = useSearchParam('pot');
  const outs = outsOf(deal);
  if (outs.kind === 'made') {
    return <Note>You have {CATEGORY_NAME[outs.category]}.</Note>;
  }
  if (outs.groups.length === 0) {
    return <Note>No outs under this estimate.</Note>;
  }
  return (
    <>
      <OutsFound groups={outs.groups} />
      <DrawPrice groups={outs.groups} unseen={unseenWith(deal.board.length)} pot={pot} />
    </>
  );
}
