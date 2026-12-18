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
import {
  act,
  handFrom,
  legacyHandFrom,
  NEW_HAND,
  restFold,
  undo,
  type HandState,
  type Move,
} from '../table/hand';
import { HERO, isSeat, nextHand, type Table } from '../table/table';

/** The player's table and the hand being played on it, saved on the device. */
export class TableSession extends Entity implements Table {
  readonly id = 'table';
  /** The player count the table was set up for. */
  readonly players: PlayerCount = DEFAULT_PLAYERS;
  readonly dealer: number = HERO;
  readonly hand: HandState = NEW_HAND;
  /** Names the hand; a new hand or a new player count gets a new one. */
  readonly handId: string = '';
  /** Goes up on every change to the hand: an action, an undo, a Rest, a moved dealer button. */
  readonly revision: number = 0;
  /** How the player judges each other seat; kept from hand to hand. */
  readonly traits: TableTraits = NO_TRAITS;
  /** The rules the saved hand was written under; a save without one used the first walk's. */
  readonly version: number = HAND_FORMAT;

  static key = 'TableSession';
}

/** The save format: 1 from the walk after the flop, whose replay refuses what its buttons don't offer. */
const HAND_FORMAT = 1;

/**
 * The reader for each save format. A save without one (`undefined`) was written by the first walk;
 * one with a format not listed here (from a newer app) is not read.
 */
const READERS: ReadonlyMap<unknown, typeof handFrom> = new Map([
  [undefined, legacyHandFrom],
  [HAND_FORMAT, handFrom],
]);

type Saved = Pick<
  TableSession,
  'players' | 'dealer' | 'hand' | 'handId' | 'revision' | 'traits' | 'version'
>;

/**
 * The hand and its revision as the screen drew them. A move (with its size), a Rest, an undo or
 * New hand carries the stamp of the buttons it was tapped on, and the session refuses it once the
 * hand has changed since: a second tap on the move that closes a street would otherwise land on
 * the next one.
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
  return {
    players,
    dealer,
    ...storedHand(saved, { players, dealer }),
    traits: traitsFrom(saved?.traits, { players }),
    version: HAND_FORMAT,
  };
}

/**
 * The saved hand with its id and revision, read by the rules of the format it was saved in. One
 * that doesn't replay, or whose format has no reader, starts over as a new hand; one saved before
 * hands had ids keeps its actions and gets an id.
 */
function storedHand(saved: Partial<Record<keyof Saved, unknown>> | undefined, table: Table) {
  const read = READERS.get(saved?.version);
  const hand = read?.(saved?.hand, table);
  const handId = typeof saved?.handId === 'string' ? saved.handId : undefined;
  if (!hand) return freshHand(handId);
  if (!handId) return { hand, handId: freshHand().handId, revision: 0 };
  const revision = Number.isInteger(saved?.revision) ? (saved?.revision as number) : 0;
  return { hand, handId, revision };
}

type HandFields = Pick<Saved, 'hand' | 'handId' | 'revision'>;

/**
 * A new hand with no actions, its id and revision 0. An id is never used twice: it is a series
 * drawn at random when the device has none (first launch, or after its data is cleared) and the
 * hand's number in that series. So a link made on another device, or before the data was cleared,
 * never names this hand. The next id comes from the last one rather than a new draw, so the
 * response shown at once and the saved one agree.
 */
function freshHand(lastId?: string): HandFields {
  const [series, count] = lastId?.split(':') ?? [];
  const number = Number(count);
  const handId =
    series && Number.isInteger(number)
      ? `${series}:${number + 1}`
      : `${Math.random().toString(36).slice(2, 10)}:0`;
  return { hand: NEW_HAND, handId, revision: 0 };
}

/**
 * Whether two hand ids come from the same series: the same device, since its data was last
 * cleared.
 */
export function sameSeries(a: string, b: string): boolean {
  return a.split(':')[0] === b.split(':')[0];
}

/** The id of a table drawn before the saved one is read; no change is accepted on it. */
const STAND_IN_ID = '';
const STAND_IN_HAND: HandFields = { hand: NEW_HAND, handId: STAND_IN_ID, revision: 0 };

/** `session` with `hand`, one revision on; the same session when the hand did not change. */
function withHand(session: Saved, hand: HandState): Saved {
  return hand === session.hand ? session : { ...session, hand, revision: session.revision + 1 };
}

/**
 * A change tapped on the hand as the screen drew it, `at`: once the hand has changed since, it is
 * refused and the session stays as it is. So a second tap lands nowhere rather than on the next
 * turn, the next street or the next hand.
 */
function stampedChange<Params extends object = object>(
  name: string,
  change: (session: Saved, params: Params) => Saved,
) {
  return sessionChange(name, (session, params: Params & { at: HandStamp }) =>
    params.at.handId !== STAND_IN_ID &&
    session.handId === params.at.handId &&
    session.revision === params.at.revision
      ? change(session, params)
      : session,
  );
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
    ...(session ? freshHand(session.handId) : STAND_IN_HAND),
    traits: traitsFrom(session?.traits, { players }),
    version: HAND_FORMAT,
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
 * Put the dealer button on `seat`. Blinds and order change, so the actions start over. The hand
 * id stays, so the page keeps the player's cards, which were dealt all the same; the revision
 * moves on, so a tap drawn before the move lands nowhere. On the seat that already has it,
 * nothing changes.
 */
export const moveDealer = sessionChange('moveDealer', (session, { seat }: { seat: number }) => {
  if (!isSeat(session, seat))
    throw new RangeError(`No seat ${seat} at a table of ${session.players}.`);
  if (seat === session.dealer) return session;
  return { ...session, dealer: seat, hand: NEW_HAND, revision: session.revision + 1 };
});

/** Start the next hand: the button moves one seat on and the actions are cleared. */
export const newHand = stampedChange('newHand', (session) => ({
  ...nextHand(session),
  ...freshHand(session.handId),
}));

/** Enter the turn of the seat whose turn it is; once the walk is over, nothing changes. */
export const recordAction = stampedChange('recordAction', (session, { move }: { move: Move }) =>
  withHand(session, act(session.hand, session, move)),
);

/** Take back the last action entered. */
export const undoAction = stampedChange('undoAction', (session) =>
  withHand(session, undo(session.hand)),
);

/**
 * Fold every seat still to act on this street before the player, or to the street's end once the
 * player has no turn coming; a seat that owes nothing checks.
 */
export const foldRest = stampedChange('foldRest', (session) =>
  withHand(session, restFold(session.hand, session)),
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
