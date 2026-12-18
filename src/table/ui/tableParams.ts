import { handOfCards, type Card } from '../../hands/cards';
import { parseCards } from '../../hands/exactCards';
import { parsePick, pickOf, type Pick } from '../../hands/pick';
import type { HandStamp } from '../../resources/TableSession';
import { currentStreet, STREETS, type PlayedTable, type Street } from '../hand';

/**
 * The table page's own search params. Each belongs to one thing, and is read only while it
 * still belongs to it (`tableView`):
 * - `hand` (ranks, before suits are known) and `hole` (the exact cards): the player's cards;
 * - `board`: the street, so it is cut to the street's length;
 * - `street`: an unwalked hand, the street picked on the row;
 * - `pot`, `twoLeft`, `bettor`, `overHalf`: the player's turn;
 * - `walk`: the saved hand they were set on, `<hand id>.<revision>`.
 */
export const TABLE_PARAMS = [
  'hand',
  'hole',
  'board',
  'street',
  'pot',
  'twoLeft',
  'bettor',
  'overHalf',
  'walk',
] as const;
export type TableParams = Readonly<Partial<Record<(typeof TABLE_PARAMS)[number], string>>>;

/** The params of one turn: what the player said about the bet they face. */
export const TURN_PARAMS = ['pot', 'twoLeft', 'bettor', 'overHalf'] as const;
export type TurnParams = Readonly<Partial<Record<(typeof TURN_PARAMS)[number], string>>>;

const cleared = <Name extends string>(names: readonly Name[]) =>
  Object.fromEntries(names.map((name) => [name, undefined])) as Record<Name, undefined>;

/** Every turn param, cleared: set on every act, undo and street change. */
export const NO_TURN = cleared(TURN_PARAMS);
/** Every table param, cleared: set on New hand. */
export const NO_TABLE = cleared(TABLE_PARAMS);

/** Board cards on each street. */
export const BOARD_LENGTH: Record<Street, number> = { preflop: 0, flop: 3, turn: 4, river: 5 };

/** The page as its params describe it, once each is checked against the saved hand. */
export interface TableView {
  /** The walk's street once a seat is entered; else the row's. */
  readonly street: Street;
  /** Whether any seat is entered: then the walk moves the street row. */
  readonly walked: boolean;
  /** The player's ranks, and whether they share a suit; from `hole` once it holds both cards. */
  readonly pick: Pick;
  /** The exact cards picked so far, at most two. */
  readonly hole: readonly Card[];
  /** The board, cut to the street's length. */
  readonly board: readonly Card[];
  readonly turn: TurnParams;
}

/** The `walk` param for the saved hand as it is now. */
export function walkParam({ handId, revision }: HandStamp): string {
  return `${handId}.${revision}`;
}

/**
 * What the params say, read against the saved table once it is `ready`. Cards and the board
 * belong to the hand the `walk` param names, and the turn's params to its revision too. A walked
 * hand takes only params set on it; an unwalked one also takes params with no `walk` (a plain
 * link). Before the saved table is read, nothing is dropped: no answer is shown then.
 */
export function tableView(
  params: TableParams,
  table: PlayedTable & HandStamp,
  ready: boolean,
): TableView {
  const walked = table.hand.stages.preflop.length > 0;
  const { handMatches, revisionMatches } = belonging(params, table, walked, ready);
  const street = walked
    ? currentStreet(table.hand, table)
    : rowStreet(handMatches ? params.street : undefined);
  const hole = handMatches ? parseCards(params.hole).slice(0, 2) : [];
  const [a, b] = hole;
  return {
    street,
    walked,
    pick: a && b ? pickOf(handOfCards(a, b)) : parsePick(handMatches ? params.hand : undefined),
    hole,
    board: handMatches ? parseCards(params.board).slice(0, BOARD_LENGTH[street]) : [],
    turn: revisionMatches
      ? Object.fromEntries(TURN_PARAMS.map((name) => [name, params[name]]))
      : {},
  };
}

/**
 * The params to set so the page's params all belong to the saved hand as it is now, or
 * `undefined` when they do. Params from another hand (or, once a seat is entered, with no `walk`)
 * drop the cards, the street and the turn; params from before the latest change to this hand drop
 * the turn. Then `walk` names the hand as it is, so whatever is set next belongs to it: a plain
 * link to an unwalked hand keeps everything and gains a `walk`.
 */
export function paramsToDrop(
  params: TableParams,
  table: PlayedTable & HandStamp,
): Partial<Record<keyof TableParams, undefined | string>> | undefined {
  const walk = walkParam(table);
  if (params.walk === walk) return undefined;
  const walked = table.hand.stages.preflop.length > 0;
  const { handMatches, revisionMatches } = belonging(params, table, walked, true);
  if (revisionMatches) return { walk };
  return { ...(handMatches ? NO_TURN : NO_TABLE), walk };
}

function belonging(
  params: TableParams,
  table: HandStamp,
  walked: boolean,
  ready: boolean,
): { handMatches: boolean; revisionMatches: boolean } {
  if (!ready || (!walked && params.walk === undefined)) {
    return { handMatches: true, revisionMatches: true };
  }
  const at = params.walk?.lastIndexOf('.') ?? -1;
  const handId = at < 0 ? undefined : params.walk!.slice(0, at);
  const handMatches = handId === table.handId;
  return {
    handMatches,
    revisionMatches: handMatches && params.walk!.slice(at + 1) === String(table.revision),
  };
}

function rowStreet(param: string | undefined): Street {
  return STREETS.find((street) => street === param) ?? 'preflop';
}
