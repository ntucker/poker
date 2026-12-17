import { blindsOf, firstToAct } from './order';
import { isRaiseSize, type RaiseSize } from './size';
import { HERO, isSeat, seatAfter, type Table } from './table';

/** One seat's turn. The big blind's check is a `call` of nothing more. */
export interface SeatAction {
  readonly seat: number;
  readonly kind: 'fold' | 'call' | 'raise';
  readonly size?: RaiseSize;
}

/**
 * A turn as entered; the seat is always the one whose turn it is. Only a raise
 * has a size, and an all-in is entered as a raise. Short all-ins (a call with a
 * seat's last chips) are not modeled yet: such a seat gets a turn again after a
 * later raise.
 */
export type Move =
  { readonly kind: 'fold' | 'call' } | { readonly kind: 'raise'; readonly size?: RaiseSize };

/**
 * One hand: what each seat did, in order, per stage. Only `preflop` is filled
 * for now. Everything else (who is in, whose turn it is, the situation) is
 * derived from it.
 */
export interface HandState {
  readonly stages: { readonly preflop: readonly SeatAction[] } & Partial<
    Record<'flop' | 'turn' | 'river', readonly SeatAction[]>
  >;
}

export const NEW_HAND: HandState = { stages: { preflop: [] } };

/** A table with the hand being played on it. */
export type PlayedTable = Table & { readonly hand: HandState };

/** The pre-flop round replayed: who folded, and whose turn it is. */
interface Round {
  readonly folded: ReadonlySet<number>;
  /** The seat to act; `undefined` when the round is over. */
  readonly next: number | undefined;
}

function replay(actions: readonly SeatAction[], table: Table): Round {
  const folded = new Set<number>();
  const allIn = new Set<number>();
  const lastActed = new Map<number, number>();
  let lastRaise = -1;
  actions.forEach((action, i) => {
    lastActed.set(action.seat, i);
    if (action.kind === 'fold') folded.add(action.seat);
    if (action.kind === 'raise') {
      lastRaise = i;
      if (action.size === 'allIn') allIn.add(action.seat);
    }
  });
  if (table.players - folded.size < 2) return { folded, next: undefined };

  // A seat still has a turn until it has acted after the last raise.
  const hasTurn = (seat: number) => {
    const acted = lastActed.get(seat);
    return !folded.has(seat) && !allIn.has(seat) && (acted === undefined || acted < lastRaise);
  };
  const last = actions[actions.length - 1];
  let seat = last ? seatAfter(table, last.seat) : firstToAct(table);
  for (let tried = 0; tried < table.players; tried++, seat = seatAfter(table, seat)) {
    if (hasTurn(seat)) return { folded, next: seat };
  }
  return { folded, next: undefined };
}

/** The seat whose turn it is before the flop, or `undefined` once the round is over. */
export function nextToAct(hand: HandState, table: Table): number | undefined {
  return replay(hand.stages.preflop, table).next;
}

/** Seats that have not folded, in seat order. */
export function seatsIn(hand: HandState, table: Table): readonly number[] {
  const { folded } = replay(hand.stages.preflop, table);
  return Array.from({ length: table.players }, (_, seat) => seat).filter((s) => !folded.has(s));
}

/** Each seat's latest action this round; a seat that hasn't acted is missing. */
export function latestActions(hand: HandState): ReadonlyMap<number, SeatAction> {
  return new Map(hand.stages.preflop.map((action) => [action.seat, action]));
}

/** The latest raise this round, or `undefined` while nobody has raised. */
export function lastRaise(hand: HandState): SeatAction | undefined {
  return hand.stages.preflop.findLast((action) => action.kind === 'raise');
}

/**
 * Whether the seat whose turn it is owes nothing to stay in: the big blind when nobody has
 * raised, whose call is a check. False once no seat has a turn.
 */
export function canCheck(hand: HandState, table: Table): boolean {
  const seat = nextToAct(hand, table);
  return seat !== undefined && seat === checkSeat(hand, table);
}

/**
 * The seat whose call is a check: the big blind while nobody has raised, since it owes
 * nothing. `undefined` once someone has raised, when no seat's call is a check.
 */
export function checkSeat(hand: HandState, table: Table): number | undefined {
  return lastRaise(hand) ? undefined : blindsOf(table).big;
}

/**
 * The hand with `move` made by the seat whose turn it is. Once the round is over no seat has
 * one, and the hand stays as it is: a second tap that lands before the buttons are disabled
 * changes nothing.
 */
export function act(hand: HandState, table: Table, move: Move): HandState {
  const seat = nextToAct(hand, table);
  if (seat === undefined) return hand;
  const action: SeatAction =
    move.kind === 'raise' && move.size
      ? { seat, kind: move.kind, size: move.size }
      : { seat, kind: move.kind };
  return withPreflop(hand, [...hand.stages.preflop, action]);
}

/** The hand without its last action. */
export function undo(hand: HandState): HandState {
  return withPreflop(hand, hand.stages.preflop.slice(0, -1));
}

function withPreflop(hand: HandState, preflop: readonly SeatAction[]): HandState {
  return { stages: { ...hand.stages, preflop } };
}

/**
 * The hand with each seat from the one whose turn it is up to the player, or to
 * the end of the round when the player has no turn coming, folded, except a big
 * blind that owes nothing, which checks: no one folds a free look.
 */
export function restFold(hand: HandState, table: Table): HandState {
  let folded = hand;
  for (let seat = nextToAct(hand, table); seat !== undefined && seat !== HERO;) {
    folded = act(folded, table, { kind: canCheck(folded, table) ? 'call' : 'fold' });
    seat = nextToAct(folded, table);
  }
  return folded;
}

/**
 * A saved hand read back for `table`. Actions that don't parse, or that don't
 * follow the betting order, give a new hand.
 */
export function handFrom(saved: unknown, table: Table): HandState {
  const preflop = (saved as { stages?: { preflop?: unknown } } | undefined)?.stages?.preflop;
  if (!Array.isArray(preflop)) return NEW_HAND;
  let hand = NEW_HAND;
  for (const action of preflop) {
    if (!isAction(action, table) || nextToAct(hand, table) !== action.seat) return NEW_HAND;
    hand = act(hand, table, action);
  }
  return hand;
}

function isAction(value: unknown, table: Table): value is SeatAction {
  const action = value as Partial<Record<keyof SeatAction, unknown>> | null;
  return (
    typeof action === 'object' &&
    action !== null &&
    isSeat(table, action.seat) &&
    (action.kind === 'fold' || action.kind === 'call' || action.kind === 'raise') &&
    (action.size === undefined || (action.kind === 'raise' && isRaiseSize(action.size)))
  );
}
