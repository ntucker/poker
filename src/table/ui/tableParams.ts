import { handOfCards, type Card } from '../../hands/cards';
import { formatCards, parseCards } from '../../hands/exactCards';
import { parsePick, pickedHand, pickOf, type Pick } from '../../hands/pick';
import type { HandStamp } from '../../resources/TableSession';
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
  /** The exact cards picked so far, at most two; one only while the ranks aren't both known. */
  readonly hole: readonly Card[];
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
  return {
    street,
    walked: isWalked(table.hand),
    pick: a && b ? pickOf(handOfCards(a, b)) : parsePick(read.hand),
    hole,
    board: parseCards(read.board).slice(0, BOARD_LENGTH[street]),
    turn: Object.fromEntries(OWNED.turn.map((name) => [name, read[name]])),
  };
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
 * unwalked one also takes params with no `walk` (a plain link). Running it twice changes nothing.
 */
export function normalize(params: TableParams, table: PlayedTable & HandStamp): TableParams {
  const walked = isWalked(table.hand);
  const [handId, revision] = parseWalk(params.walk);
  const plainLink = params.walk === undefined && !walked;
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
  // More than two cards of the player's is no hand: dropped, so the cards are asked again. One
  // exact card goes with both ranks known: the suits are asked for the two together.
  const holeCards = parseCards(out.hole).length;
  if (holeCards > 2 || (holeCards === 1 && pickedHand(parsePick(out.hand)))) out.hole = undefined;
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

/** The hand id and revision a `walk` param names; none for a missing or malformed one. */
function parseWalk(walk: string | undefined): [string | undefined, number | undefined] {
  const at = walk?.lastIndexOf('.') ?? -1;
  return at < 0 ? [undefined, undefined] : [walk!.slice(0, at), Number(walk!.slice(at + 1))];
}

/** The walk's street once a seat is entered; else the row's. */
function streetOf(params: TableParams, table: PlayedTable): Street {
  return isWalked(table.hand)
    ? currentStreet(table.hand, table)
    : (STREETS.find((street) => street === params.street) ?? 'preflop');
}
