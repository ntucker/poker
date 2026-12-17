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
  /** How the player judges each other seat; kept from hand to hand. */
  readonly traits: TableTraits = NO_TRAITS;

  static key = 'TableSession';
}

type Saved = Pick<TableSession, 'players' | 'dealer' | 'hand' | 'traits'>;

const SAVED = 'table';

const withId = (saved: Saved) => ({ id: 'table' as const, ...saved });

function stored(): Saved {
  const saved = loadSaved(SAVED) as Partial<Record<keyof Saved, unknown>> | undefined;
  const players = isPlayerCount(saved?.players) ? saved.players : DEFAULT_PLAYERS;
  const dealer = isSeat({ players }, saved?.dealer) ? saved.dealer : HERO;
  return {
    players,
    dealer,
    hand: handFrom(saved?.hand, { players, dealer }),
    traits: traitsFrom(saved?.traits, { players }),
  };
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
    traits: traitsFrom(session?.traits, { players }),
  });
}

/** The saved session made to fit `players`; saves it when that changed it. */
export function loadForPlayers(players: PlayerCount) {
  const saved = stored();
  const session = fitToPlayers(saved, players);
  if (session.players !== saved.players) save(SAVED, session);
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
  return { ...session, dealer: seat, hand: NEW_HAND };
});

/** Start the next hand: the button moves one seat on and the actions are cleared. */
export const newHand = sessionChange('newHand', (session) => ({
  ...nextHand(session),
  hand: NEW_HAND,
}));

/** Enter the turn of the seat whose turn it is; once the round is over, nothing changes. */
export const recordAction = sessionChange('recordAction', (session, move: Move) => ({
  ...session,
  hand: act(session.hand, session, move),
}));

/** Take back the last action entered. */
export const undoAction = sessionChange('undoAction', (session) => ({
  ...session,
  hand: undo(session.hand),
}));

/** Fold every seat still to act before the player (or to the end of the round); a big blind that owes nothing checks. */
export const foldRest = sessionChange('foldRest', (session) => ({
  ...session,
  hand: restFold(session.hand, session),
}));

/** Set how the player judges another seat; a trait set to undefined goes back to its fallback. */
export const setTraits = sessionChange(
  'setTraits',
  (session, { seat, traits }: { seat: number; traits: SeatTraits }) => {
    if (!isSeat(session, seat) || seat === HERO)
      throw new RangeError(`No other player in seat ${seat} at a table of ${session.players}.`);
    return { ...session, traits: withTraits(session.traits, seat, traits) };
  },
);
