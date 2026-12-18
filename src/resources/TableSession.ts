import { Endpoint, Entity } from '@data-client/endpoint';

import {
  NO_TRAITS,
  traitsFrom,
  withTraits,
  type SeatTraits,
  type TableTraits,
} from '../opponents/traits';
import { DEFAULT_PLAYERS, isPlayerCount, type PlayerCount } from '../players/players';
import { loadSaved, save } from '../storage/device';
import { act, handFrom, NEW_HAND, restFold, undo, type HandState, type Move } from '../table/hand';
import { HERO, isSeat, nextHand, type Table } from '../table/table';

/** The player's table and the hand being played on it, saved on the device. */
export class TableSession extends Entity implements Table {
  readonly id = 'table';
  /** The player count the table was set up for. */
  readonly players: PlayerCount = DEFAULT_PLAYERS;
  readonly dealer: number = HERO;
  readonly hand: HandState = NEW_HAND;
  /** Names the hand; a new hand, a moved dealer button or a new player count gets a new one. */
  readonly handId: string = '';
  /** Goes up on every change to the hand: an action, an undo, a Rest. */
  readonly revision: number = 0;
  /** How the player judges each other seat; kept from hand to hand. */
  readonly traits: TableTraits = NO_TRAITS;

  static key = 'TableSession';
}

type Saved = Pick<TableSession, 'players' | 'dealer' | 'hand' | 'handId' | 'revision' | 'traits'>;

/**
 * The hand and its revision as the screen drew them. A move, a size or a Rest carries the stamp
 * of the buttons it was tapped on, and the session refuses it once the hand has changed since:
 * a second tap on the move that closes a street would otherwise land on the next one.
 */
export type HandStamp = Pick<TableSession, 'handId' | 'revision'>;

/** The stamp of `session` as it is now. */
export function stampOf({ handId, revision }: HandStamp): HandStamp {
  return { handId, revision };
}

const SAVED = 'table';

const withId = (saved: Saved) => ({ id: 'table' as const, ...saved });

function stored(): Saved {
  const saved = loadSaved(SAVED) as Partial<Record<keyof Saved, unknown>> | undefined;
  const players = isPlayerCount(saved?.players) ? saved.players : DEFAULT_PLAYERS;
  const dealer = isSeat({ players }, saved?.dealer) ? saved.dealer : HERO;
  const hand = handFrom(saved?.hand, { players, dealer });
  const handId = typeof saved?.handId === 'string' ? saved.handId : undefined;
  const revision = Number.isInteger(saved?.revision) ? (saved?.revision as number) : 0;
  return {
    players,
    dealer,
    // A hand that doesn't replay starts over as a new one. One saved before hands had ids keeps
    // its actions and gets an id.
    ...(!hand
      ? { hand: NEW_HAND, ...freshHand(handId) }
      : handId
        ? { hand, handId, revision }
        : { hand, ...freshHand() }),
    traits: traitsFrom(saved?.traits, { players }),
  };
}

/**
 * A new hand's id and revision. Ids are a random series, one per device until its data is cleared,
 * and the hand's number in it, so no id comes back and a link from another device or from before
 * the data was cleared never names this hand. Deriving the next id from the last keeps it the same
 * in the shown-at-once response and the saved one.
 */
function freshHand(lastId?: string): HandStamp {
  const [series, count] = lastId?.split(':') ?? [];
  const number = Number(count);
  return series && Number.isInteger(number)
    ? { handId: `${series}:${number + 1}`, revision: 0 }
    : { handId: `${Math.random().toString(36).slice(2, 10)}:0`, revision: 0 };
}

/** `session` with `hand`, one revision on; the same session when the hand did not change. */
function withHand(session: Saved, hand: HandState): Saved {
  return hand === session.hand ? session : { ...session, hand, revision: session.revision + 1 };
}

/** Whether `at` is the stamp of `session` now. */
function isAt(session: Saved, at: HandStamp): boolean {
  return session.handId === at.handId && session.revision === at.revision;
}

/**
 * The session for a table of `players`. A different count than the session was
 * set up for, or no session yet, starts over: the dealer button returns to the
 * player and the hand is cleared, since seats and betting order no longer match.
 * The traits of the seats the table keeps stay.
 */
export function fitToPlayers(session: Saved | undefined, players: PlayerCount) {
  if (session?.players === players) return withId(session);
  return withId({
    ...session,
    players,
    dealer: HERO,
    hand: NEW_HAND,
    ...freshHand(session?.handId),
    traits: traitsFrom(session?.traits, { players }),
  });
}

/**
 * The saved session made to fit `players`, and saved: reading it may have changed it (another
 * count, or a hand id given to a table saved without one), and every later change reads it back.
 */
export function loadForPlayers(players: PlayerCount) {
  const session = fitToPlayers(stored(), players);
  save(SAVED, session);
  return session;
}

/**
 * The saved session for the player count in Settings; read once, then kept in
 * the store. Changing the count through `setPlayers` updates it too.
 */
export const getTableSession = new Endpoint(
  async ({ players }: { players: PlayerCount }) => loadForPlayers(players),
  { schema: TableSession, name: 'getTableSession', dataExpiryLength: Infinity },
);

/** An endpoint that changes the session, shown at once and saved on the device. */
function sessionChange<Params = void>(
  name: string,
  change: (session: Saved, params: Params) => Saved,
) {
  return new Endpoint(
    async (params: Params) => {
      const next = withId(change(stored(), params));
      save(SAVED, next);
      return next;
    },
    {
      schema: TableSession,
      name,
      sideEffect: true,
      getOptimisticResponse(snap, params: Params) {
        const known = snap.get(TableSession, { id: 'table' });
        return withId(change(known ?? stored(), params));
      },
    },
  );
}

/**
 * Put the dealer button on `seat`. Blinds and order change, so the hand starts over; on the
 * seat that already has it, nothing changes.
 */
export const moveDealer = sessionChange('moveDealer', (session, { seat }: { seat: number }) => {
  if (!isSeat(session, seat))
    throw new RangeError(`No seat ${seat} at a table of ${session.players}.`);
  if (seat === session.dealer) return session;
  return { ...session, dealer: seat, hand: NEW_HAND, ...freshHand(session.handId) };
});

/** Start the next hand: the button moves one seat on and the actions are cleared. */
export const newHand = sessionChange('newHand', (session) => ({
  ...nextHand(session),
  hand: NEW_HAND,
  ...freshHand(session.handId),
}));

/**
 * Enter the turn of the seat whose turn it is. Nothing changes once the walk is over, or when
 * `at` is not the hand as it is now.
 */
export const recordAction = sessionChange(
  'recordAction',
  (session, { move, at }: { move: Move; at: HandStamp }) =>
    isAt(session, at) ? withHand(session, act(session.hand, session, move)) : session,
);

/** Take back the last action entered. */
export const undoAction = sessionChange('undoAction', (session) =>
  withHand(session, undo(session.hand)),
);

/**
 * Fold every seat still to act on this street before the player, or to the street's end once the
 * player has no turn coming; a seat that owes nothing checks. Nothing changes when `at` is not the
 * hand as it is now.
 */
export const foldRest = sessionChange('foldRest', (session, { at }: { at: HandStamp }) =>
  isAt(session, at) ? withHand(session, restFold(session.hand, session)) : session,
);

/** Set how the player judges another seat; a trait set to undefined goes back to its fallback. */
export const setTraits = sessionChange(
  'setTraits',
  (session, { seat, traits }: { seat: number; traits: SeatTraits }) => {
    if (!isSeat(session, seat) || seat === HERO)
      throw new RangeError(`No other player in seat ${seat} at a table of ${session.players}.`);
    return { ...session, traits: withTraits(session.traits, seat, traits) };
  },
);
