import { handOfCards, type Card } from '../../hands/cards';
import { formatCards, parseCards } from '../../hands/exactCards';
import { parsePick, pickCards, pickOf, withoutCard, type Pick } from '../../hands/pick';
import { sameSeries, type HandStamp } from '../../resources/TableSession';
import { TAP_PARAMS } from '../../preflop/tap';
import {
  BOARD_LENGTH,
  currentStreet,
  isWalked,
  STREETS,
  type PlayedTable,
  type Street,
} from '../hand';

/** The one-tap params but the stacks. */
type TapAnswer = Exclude<(typeof TAP_PARAMS)[number], 'stack'>;

/**
 * The table page's params, by what each belongs to. A change to that thing drops it, wherever the
 * change comes from (`normalize`):
 * - `hand`: the hand the `walk` param names. The player's ranks (`hand`), exact cards (`hole`) and
 *   the board, which is also cut to the street's length.
 * - `unwalked`: that hand while no seat is entered. The row's street and the one-tap answer's
 *   params; the first seat entered replaces them.
 * - `turn`: that hand at the revision `walk` names. What the player said about the bet they face.
 * `walk` itself names the saved hand they were set on, `<hand id>.<revision>`. The stacks (`stack`)
 * are a read of the table and belong to none of these.
 */
const OWNED = {
  hand: ['hand', 'hole', 'board'],
  unwalked: ['street', ...TAP_PARAMS.filter((name): name is TapAnswer => name !== 'stack')],
  turn: ['pot', 'twoLeft', 'bettor', 'overHalf'],
} as const;

type Owned = (typeof OWNED)[keyof typeof OWNED][number];
export type TableParams = Readonly<Partial<Record<Owned | 'walk', string>>>;
export type TurnParams = Readonly<Partial<Record<(typeof OWNED.turn)[number], string>>>;

/** Every param `normalize` owns, to read from the page. */
export const TABLE_PARAMS: readonly (keyof TableParams)[] = [
  ...Object.values(OWNED).flat(),
  'walk',
];

/** The turn's params, cleared: the row's street changes the turn without a new revision. */
export const NO_TURN = Object.fromEntries(OWNED.turn.map((name) => [name, undefined])) as Record<
  keyof TurnParams,
  undefined
>;

/** The page as its params describe it, once each is checked against the saved hand. */
export interface TableView {
  /** The walk's street once a seat is entered; else the row's. */
  readonly street: Street;
  /** Whether any seat is entered: then the walk moves the street row. */
  readonly walked: boolean;
  /** The player's ranks, and whether they share a suit; from `hole` once it holds both cards. */
  readonly pick: Pick;
  /** The exact cards picked so far, at most two; one only with no ranks. */
  readonly hole: readonly Card[];
  /** The player's two card slots: the exact cards once one is picked, else the ranks. */
  readonly cards: readonly (Card | undefined)[];
  /** The board, cut to the street's length. */
  readonly board: readonly Card[];
  readonly turn: TurnParams;
}

/**
 * What the params say. Once the saved table is `ready` they are read as `normalize` leaves them;
 * before, as they are, since no answer is shown then.
 */
export function tableView(
  params: TableParams,
  table: PlayedTable & HandStamp,
  ready: boolean,
): TableView {
  const read = ready ? normalize(params, table) : params;
  const street = streetOf(read, table);
  const hole = parseCards(read.hole).slice(0, 2);
  const [a, b] = hole;
  const pick = a && b ? pickOf(handOfCards(a, b)) : parsePick(read.hand);
  return {
    street,
    walked: isWalked(table.hand),
    pick,
    hole,
    cards: a ? [a, b] : pickCards(pick),
    board: parseCards(read.board).slice(0, BOARD_LENGTH[street]),
    turn: Object.fromEntries(OWNED.turn.map((name) => [name, read[name]])),
  };
}

/**
 * The player's cards with slot `index` given back. Before the flop the card's rank goes back to an
 * empty slot. After it the exact cards go back to their ranks, so the suits are asked again; a rank
 * goes back to an empty slot.
 */
export function withoutHandCard({ street, hole, pick, cards }: TableView, index: number): Pick {
  if (street !== 'preflop' && hole.length > 0) return pick;
  // The pick lists ranks high first; the slots follow the order the cards were picked in.
  const rank = cards[index]?.rank;
  return rank ? withoutCard(pick, pick.ranks.indexOf(rank)) : pick;
}

/**
 * The params to set so the page holds what `normalize` leaves, or `undefined` when it already
 * does. The page writes them, so a later tap can't bring a dropped param back.
 */
export function paramsToFix(
  params: TableParams,
  table: PlayedTable & HandStamp,
): TableParams | undefined {
  const fixed = normalize(params, table);
  const changed = TABLE_PARAMS.filter((name) => fixed[name] !== params[name]);
  return changed.length > 0
    ? Object.fromEntries(changed.map((name) => [name, fixed[name]]))
    : undefined;
}

/**
 * The params with everything that no longer belongs dropped, the board cut to the street, and
 * `walk` naming the saved hand as it is now. A walked hand takes only params set on it; an
 * unwalked one also takes a plain link: one with no `walk`, or one whose `walk` names a hand from
 * another device, which means nothing here. Running it twice changes nothing.
 */
export function normalize(params: TableParams, table: PlayedTable & HandStamp): TableParams {
  const walked = isWalked(table.hand);
  const [handId, revision] = parseWalk(params.walk);
  const foreign = handId !== undefined && !sameSeries(handId, table.handId);
  const plainLink = (params.walk === undefined || foreign) && !walked;
  const sameHand = plainLink || handId === table.handId;
  const sameRevision = plainLink || (sameHand && revision === table.revision);
  const keeps: Record<keyof typeof OWNED, boolean> = {
    hand: sameHand,
    unwalked: sameHand && !walked,
    turn: sameRevision,
  };
  const out: Partial<Record<keyof TableParams, string>> = { walk: walkParam(table) };
  for (const [owner, names] of Object.entries(OWNED) as [keyof typeof OWNED, readonly Owned[]][]) {
    if (keeps[owner]) for (const name of names) out[name] = params[name];
  }
  // Exact cards and ranks never coexist half-picked: the exact cards are written without ranks.
  // So a partial `hole` beside any ranks, or more than two cards, comes from a link and is
  // dropped, and the cards are asked again.
  const holeCards = parseCards(out.hole).length;
  const ranked = parsePick(out.hand).ranks.length > 0;
  if (holeCards > 2 || (holeCards < 2 && ranked)) out.hole = undefined;
  if (out.board) {
    const length = BOARD_LENGTH[streetOf(out, table)];
    out.board = formatCards(parseCards(out.board).slice(0, length)) || undefined;
  }
  return out;
}

/** The `walk` param for the saved hand as it is now. */
function walkParam({ handId, revision }: HandStamp): string {
  return `${handId}.${revision}`;
}

/** The hand id and revision a `walk` param names; none for a missing one, or one with no id. */
function parseWalk(walk: string | undefined): [string | undefined, number | undefined] {
  const at = walk?.lastIndexOf('.') ?? -1;
  return at < 1 ? [undefined, undefined] : [walk!.slice(0, at), Number(walk!.slice(at + 1))];
}

/** The walk's street once a seat is entered; else the row's. */
function streetOf(params: TableParams, table: PlayedTable): Street {
  return isWalked(table.hand)
    ? currentStreet(table.hand, table)
    : (STREETS.find((street) => street === params.street) ?? 'preflop');
}
