import { blindsOf, postflopOrder, preflopOrder } from './order';
import { isRaiseSize, type RaiseSize } from './size';
import { HERO, isSeat, seatAfter, seatsOf, type Table } from './table';

/** The betting rounds of a hand, in order. */
export const STREETS = ['preflop', 'flop', 'turn', 'river'] as const;
export type Street = (typeof STREETS)[number];

/** Board cards on each street. */
export const BOARD_LENGTH: Record<Street, number> = { preflop: 0, flop: 3, turn: 4, river: 5 };

/** Whether any seat is entered: then the walk, not the street row, says where the hand is. */
export function isWalked(hand: HandState): boolean {
  return hand.stages.preflop.length > 0;
}

/**
 * One seat's turn. A check is a `call` of nothing more, and a bet is a street's first `raise`
 * after the flop. A call that puts the seat all-in, for the full amount or less, is marked
 * `allIn`; an all-in raise has the size `allIn`.
 */
export interface SeatAction {
  readonly seat: number;
  readonly kind: 'fold' | 'call' | 'raise';
  readonly size?: RaiseSize;
  readonly allIn?: true;
}

/**
 * A turn as entered; the seat is always the one whose turn it is. Before the flop a raise has a
 * size, and so does a street's first raise (its bet) after it; a later raise there keeps only
 * whether it is all-in.
 */
export type Move =
  | { readonly kind: 'fold' }
  | { readonly kind: 'call'; readonly allIn?: true }
  | { readonly kind: 'raise'; readonly size?: RaiseSize };

/**
 * One hand: what each seat did, in order, per street. A street has a list once its first action
 * is entered. Everything else (who is in, whose turn it is, which street the hand is on) is
 * derived from it.
 */
export interface HandState {
  readonly stages: { readonly preflop: readonly SeatAction[] } & Partial<
    Record<Exclude<Street, 'preflop'>, readonly SeatAction[]>
  >;
  /**
   * Set on a hand saved before the walk's rules were strict that they refuse: its actions show,
   * and it takes no more (no turn, no undo) until a new hand.
   */
  readonly ended?: true;
}

export const NEW_HAND: HandState = { stages: { preflop: [] } };

/** A table with the hand being played on it. */
export type PlayedTable = Table & { readonly hand: HandState };

/** The turn of the seat to act, and what it may do. */
export interface Turn {
  readonly seat: number;
  /** Whether it owes chips to stay in: then it may fold or call all-in; else it checks. */
  readonly owes: boolean;
  /** Whether Raise is offered: not when every other seat still in is all-in. */
  readonly mayRaise: boolean;
  /** Whether a raise now is the street's bet, after the flop: then it has a size. */
  readonly opens: boolean;
}

/** An action as the table reads it, from what the seat owed when it acted. */
export type ActionWord = 'fold' | 'check' | 'call' | 'bet' | 'raise';

/** A seat's action with the word for it. */
export interface ShownAction {
  readonly action: SeatAction;
  readonly word: ActionWord;
}

/** The street the hand is on: the first whose round is not over, or the one where the walk ended. */
export function currentStreet(hand: HandState, table: Table): Street {
  return currentRound(replay(hand, table)).street;
}

/** The turn of the seat to act, or `undefined` once the walk is over. */
export function turnOf(hand: HandState, table: Table): Turn | undefined {
  return currentRound(replay(hand, table)).turn;
}

/** The seat whose turn it is, or `undefined` once the walk is over. */
export function nextToAct(hand: HandState, table: Table): number | undefined {
  return turnOf(hand, table)?.seat;
}

/**
 * Whether the walk is over: one seat is left, the river round is over, or fewer than two seats
 * still in can bet, so no more rounds are played. Folding or going all-in does not end it for the
 * player: every seat's actions are recorded to the end.
 */
export function walkOver(hand: HandState, table: Table): boolean {
  return replay(hand, table).over;
}

/** Seats that have not folded this hand, in seat order. */
export function seatsIn(hand: HandState, table: Table): readonly number[] {
  const { folded } = replay(hand, table);
  return seatsOf(table).filter((seat) => !folded.has(seat));
}

/** Seats that are all-in, on this street or an earlier one, in seat order. */
export function allInSeats(hand: HandState, table: Table): readonly number[] {
  const { allIn } = replay(hand, table);
  return seatsOf(table).filter((seat) => allIn.has(seat));
}

/** The current street's actions so far. */
export function streetActions(hand: HandState, table: Table): readonly SeatAction[] {
  return currentRound(replay(hand, table)).actions;
}

/**
 * Each seat's latest action on the current street, and for a seat that is out of the betting
 * (folded or all-in) on an earlier one, its last action of the hand. A seat still betting that
 * has not acted on this street is missing.
 */
export function latestActions(hand: HandState, table: Table): ReadonlyMap<number, ShownAction> {
  const { rounds, folded, allIn } = replay(hand, table);
  const shown = new Map<number, ShownAction>();
  rounds.forEach((round, r) =>
    round.actions.forEach((action, i) => {
      const current = r === rounds.length - 1;
      if (current || folded.has(action.seat) || allIn.has(action.seat)) {
        shown.set(action.seat, { action, word: round.words[i]! });
      }
    }),
  );
  return shown;
}

/** The latest raise on the current street, or `undefined` while nobody has raised there. */
export function lastRaise(hand: HandState, table: Table): SeatAction | undefined {
  return streetActions(hand, table).findLast((action) => action.kind === 'raise');
}

/**
 * The hand with `move` made by the seat whose turn it is, on the current street, when the rules
 * allow it there (`allows`). Otherwise, and once the walk is over, the hand stays as it is.
 */
export function act(hand: HandState, table: Table, move: Move): HandState {
  const turn = turnOf(hand, table);
  return turn && allows(turn, move, currentStreet(hand, table)) ? enter(hand, table, move) : hand;
}

/**
 * Whether the rules take `move` on `turn`. A call all-in needs something owed; a raise needs
 * another seat that can answer it, and a size when it is a bet or comes before the flop. A fold
 * with nothing owed is never offered, but it is taken: the first walk offered it to the big
 * blind, and the hands it saved must load.
 */
export function allows(turn: Turn, move: Move, street: Street): boolean {
  if (move.kind === 'call') return !move.allIn || turn.owes;
  if (move.kind === 'raise') {
    return turn.mayRaise && (move.size !== undefined || (street !== 'preflop' && !turn.opens));
  }
  return true;
}

/** The hand without its last action, which may step back across a street. An ended hand stays. */
export function undo(hand: HandState): HandState {
  if (hand.ended) return hand;
  const street = STREETS.findLast((s) => (hand.stages[s]?.length ?? 0) > 0);
  return street ? withStage(hand, street, hand.stages[street]!.slice(0, -1)) : hand;
}

/**
 * The hand with the seats still to act on this street folded, or checking where they owe
 * nothing: no one folds a free look. While the player has a turn coming it stops there; once the
 * player has folded or is all-in it runs to the street's end, which ends the hand if one seat is
 * left.
 */
export function restFold(hand: HandState, table: Table): HandState {
  const street = currentStreet(hand, table);
  let rested = hand;
  for (;;) {
    const round = currentRound(replay(rested, table));
    if (round.street !== street || !round.turn || round.turn.seat === HERO) return rested;
    rested = act(rested, table, { kind: round.turn.owes ? 'fold' : 'call' });
  }
}

/**
 * Whether Rest checks for every seat it covers, since none of them owes anything; otherwise it
 * folds at least one. False when it covers no seat.
 */
export function restChecks(hand: HandState, table: Table): boolean {
  const street = currentStreet(hand, table);
  const before = hand.stages[street]?.length ?? 0;
  const rested = restFold(hand, table).stages[street]?.slice(before) ?? [];
  return rested.length > 0 && rested.every((action) => action.kind === 'call');
}

/**
 * A hand saved in today's format read back for `table`, or `undefined` when it does not parse or
 * the rules refuse it: an action out of turn, a move the buttons don't offer (`allows`), a street
 * before the one before it is over, or after the walk ended. One saved as ended keeps its log
 * as it was and stays ended.
 */
export function handFrom(saved: unknown, table: Table): HandState | undefined {
  if ((saved as HandState | null)?.ended !== true) return readLog(saved, table, act);
  const hand = readLog(saved, table, enter);
  return hand && { ...hand, ended: true };
}

/**
 * A hand saved before saves had a format, which the first walk wrote before the flop with looser
 * rules. One today's rules take loads as it is; one only the looser rules take (a raise heads-up
 * against an all-in) loads ended, never reset and never walked on.
 */
export function legacyHandFrom(saved: unknown, table: Table): HandState | undefined {
  const strict = readLog(saved, table, act);
  if (strict) return strict;
  const loose = readLog(saved, table, enter);
  return loose && { ...loose, ended: true };
}

/** One street's betting replayed. */
interface Round {
  readonly street: Street;
  readonly actions: readonly SeatAction[];
  /** The word for each of `actions`, read when it was made. */
  readonly words: readonly ActionWord[];
  /** `undefined` once the round is over. */
  readonly turn: Turn | undefined;
  /** Whether fewer than two seats can still bet, so once this round is over no other is played. */
  readonly endsWalk: boolean;
}

/** A hand replayed street by street. */
interface Replay {
  /** Every street reached; the last is the current one. */
  readonly rounds: readonly Round[];
  readonly folded: ReadonlySet<number>;
  readonly allIn: ReadonlySet<number>;
  readonly over: boolean;
}

/**
 * Plays each street in turn until one is still going or the walk ends. Actions saved past that
 * point are ignored; `handFrom` refuses them.
 */
function replay(hand: HandState, table: Table): Replay {
  const folded = new Set<number>();
  const allIn = new Set<number>();
  const rounds: Round[] = [];
  for (const street of STREETS) {
    const round = playRound(street, hand.stages[street] ?? [], table, folded, allIn);
    if (round.turn && hand.ended) {
      // An ended hand stays on the last street it has actions on.
      if (round.actions.length > 0 || rounds.length === 0)
        rounds.push({ ...round, turn: undefined });
      break;
    }
    rounds.push(round);
    if (round.turn) return { rounds, folded, allIn, over: false };
    if (round.endsWalk) break;
  }
  return { rounds, folded, allIn, over: true };
}

/**
 * The hand `move` makes on the turn of the seat to act, without asking whether the rules allow
 * it; once the walk is over the hand stays as it is. `act` checks first; only a log saved under
 * looser rules is read with this alone.
 */
function enter(hand: HandState, table: Table, move: Move): HandState {
  const { street, actions, turn } = currentRound(replay(hand, table));
  if (!turn) return hand;
  return withStage(hand, street, [...actions, actionOf(turn, move, street === 'preflop')]);
}

/** A saved log replayed move by move with `step`; `undefined` when any move is not taken as is. */
function readLog(
  saved: unknown,
  table: Table,
  step: (hand: HandState, table: Table, move: Move) => HandState,
): HandState | undefined {
  const stages = (saved as { stages?: Partial<Record<Street, unknown>> } | null)?.stages;
  if (!Array.isArray(stages?.preflop)) return undefined;
  let hand = NEW_HAND;
  for (const street of STREETS) {
    const actions = stages[street] ?? [];
    if (!Array.isArray(actions)) return undefined;
    for (const action of actions) {
      if (!isAction(action, table)) return undefined;
      const next = step(hand, table, action);
      const entered = next.stages[street];
      if (entered?.length !== (hand.stages[street]?.length ?? 0) + 1) return undefined;
      if (!sameAction(entered.at(-1)!, action)) return undefined;
      hand = next;
    }
  }
  return hand;
}

function currentRound(replayed: Replay): Round {
  return replayed.rounds.at(-1)!;
}

/**
 * One street's actions played on top of the earlier ones' `folded` and `allIn`, which it adds to.
 * Whose turn it is follows `hasTurn` in `betting.ts` until the walk records amounts
 * (opponent-model piece D): change both together. Without amounts, Raise is offered whenever
 * another seat can still bet.
 * A seat has a turn while it is in, not all-in, and either owes chips or has not acted with
 * another seat able to answer it. So a round with fewer than two seats able to bet asks no check
 * of anyone, while a seat facing an all-in still gets its call.
 */
function playRound(
  street: Street,
  actions: readonly SeatAction[],
  table: Table,
  folded: Set<number>,
  allIn: Set<number>,
): Round {
  const lastActed = new Map<number, number>();
  let lastRaise = -1;
  const { big } = blindsOf(table);
  const owes = (seat: number) => {
    const acted = lastActed.get(seat);
    if (acted !== undefined) return acted < lastRaise;
    // Before the flop the blinds are a bet that every seat but the big blind owes.
    return lastRaise >= 0 || (street === 'preflop' && seat !== big);
  };
  // A raise is the street's bet when no one has raised on it, after the flop.
  const opens = () => street !== 'preflop' && lastRaise < 0;
  const words = actions.map((action, i) => {
    const word = wordOf(action, owes(action.seat), opens());
    lastActed.set(action.seat, i);
    if (action.kind === 'fold') folded.add(action.seat);
    if (action.kind === 'raise') lastRaise = i;
    if (action.size === 'allIn' || action.allIn) allIn.add(action.seat);
    return word;
  });

  const canBet = seatsOf(table).filter((seat) => !folded.has(seat) && !allIn.has(seat));
  const round = { street, actions, words, turn: undefined, endsWalk: canBet.length < 2 };
  if (table.players - folded.size < 2) return round;
  const hasTurn = (seat: number) =>
    canBet.includes(seat) && (owes(seat) || (!lastActed.has(seat) && canBet.length > 1));
  const last = actions.at(-1);
  let seat = last ? seatAfter(table, last.seat) : firstOf(street, table);
  for (let tried = 0; tried < table.players; tried++, seat = seatAfter(table, seat)) {
    if (hasTurn(seat)) {
      const mayRaise = canBet.some((other) => other !== seat);
      return { ...round, turn: { seat, owes: owes(seat), mayRaise, opens: opens() } };
    }
  }
  return round;
}

function firstOf(street: Street, table: Table): number {
  return (street === 'preflop' ? preflopOrder(table) : postflopOrder(table))[0]!;
}

/** The word for `action`: a call of nothing is a check, and a raise that opens the street a bet. */
function wordOf(action: SeatAction, owed: boolean, opens: boolean): ActionWord {
  if (action.kind === 'fold') return 'fold';
  if (action.kind === 'call') return owed ? 'call' : 'check';
  return opens ? 'bet' : 'raise';
}

/**
 * The action `move` records on `turn`. A raise keeps its size before the flop and when it is the
 * street's bet; a raise over a bet after the flop keeps only whether it is all-in.
 */
function actionOf({ seat, opens }: Turn, move: Move, preflop: boolean): SeatAction {
  if (move.kind === 'call' && move.allIn) return { seat, kind: 'call', allIn: true };
  if (move.kind !== 'raise' || !move.size) return { seat, kind: move.kind };
  return preflop || opens || move.size === 'allIn'
    ? { seat, kind: 'raise', size: move.size }
    : { seat, kind: 'raise' };
}

function withStage(hand: HandState, street: Street, actions: readonly SeatAction[]): HandState {
  const stages: Record<string, readonly SeatAction[]> = { ...hand.stages, [street]: actions };
  // A street has a list only once something happened on it, so an undo gives back the same shape.
  if (street !== 'preflop' && actions.length === 0) delete stages[street];
  return { stages: stages as HandState['stages'] };
}

function sameAction(a: SeatAction, b: SeatAction): boolean {
  return a.seat === b.seat && a.kind === b.kind && a.size === b.size && a.allIn === b.allIn;
}

function isAction(value: unknown, table: Table): value is SeatAction {
  const action = value as Partial<Record<keyof SeatAction, unknown>> | null;
  return (
    typeof action === 'object' &&
    action !== null &&
    isSeat(table, action.seat) &&
    (action.kind === 'fold' || action.kind === 'call' || action.kind === 'raise') &&
    (action.size === undefined || (action.kind === 'raise' && isRaiseSize(action.size))) &&
    (action.allIn === undefined || (action.kind === 'call' && action.allIn === true))
  );
}
