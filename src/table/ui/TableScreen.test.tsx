import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { DataProvider } from '@data-client/react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import type { PlayerCount } from '../../players/players';
import { DEFAULT_SETTINGS } from '../../resources/Settings';
import { loadSaved, save } from '../../storage/device';
import type { SeatAction } from '../../table/hand';
import { TableScreen } from './TableScreen';

jest.mock('expo-sqlite/localStorage/install', () => ({}));
// The seat sheet is a Silk dialog, which the test stand-in for Silk doesn't draw.
jest.mock('./SeatSheet', () => ({ SeatSheet: () => null }));
// The camera needs native modules Jest doesn't have; these tests pick cards by hand.
jest.mock('../../vision/ui/CardCamera', () => ({ CardCamera: () => null }));
// The page's search params, as the router keeps them: `setParams` merges, as Expo Router's does.
jest.mock('expo-router', () => {
  const { useSyncExternalStore } = jest.requireActual<typeof import('react')>('react');
  const listeners = new Set<() => void>();
  const page = { params: {} as Record<string, string | undefined> };
  const router = {
    setParams(next: Record<string, string | undefined>) {
      page.params = { ...page.params, ...next };
      listeners.forEach((listener) => listener());
    },
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  return {
    page,
    useRouter: () => router,
    useLocalSearchParams: () => useSyncExternalStore(subscribe, () => page.params),
  };
});

/** Sets page params as the pot slider does. */
const setParams = (next: Record<string, string | undefined>) =>
  (
    jest.requireMock('expo-router') as {
      useRouter: () => { setParams: (next: Record<string, string | undefined>) => void };
    }
  )
    .useRouter()
    .setParams(next);

/** The page's params now. */
const pageParams = () =>
  (jest.requireMock('expo-router') as { page: { params: Record<string, string | undefined> } }).page
    .params;

// Cleanup is async: an unmount left running overlaps the next render.
afterEach(() => cleanup());

type Stages = Partial<Record<'preflop' | 'flop' | 'turn' | 'river', SeatAction[]>>;

/** A table saved on the device in today's format, with the button on the player. */
function saveTable(players: PlayerCount, stages: Stages, more: object = {}) {
  save('settings', { ...DEFAULT_SETTINGS, players });
  save('table', {
    players,
    dealer: 0,
    hand: { stages: { preflop: [], ...stages } },
    handId: 'saved:3',
    revision: 7,
    version: 1,
    ...more,
  });
}

/** The page opened at `url` once the saved table is read and the params checked against it. */
async function open(url: string) {
  const query = new URLSearchParams(url.split('?')[1] ?? '');
  (jest.requireMock('expo-router') as { page: { params: object } }).page.params =
    Object.fromEntries(query);
  await render(
    <DataProvider>
      <TableScreen />
    </DataProvider>,
  );
  await waitFor(() => {
    const saved = loadSaved('table') as { handId?: string; revision?: number } | undefined;
    expect(pageParams().walk).toBe(`${saved?.handId}.${saved?.revision}`);
  });
  return { getSearchParams: pageParams };
}

const press = (label: string) => fireEvent.press(screen.getByText(label));
const prompt = (text: string) => waitFor(() => expect(screen.getByText(text)).toBeTruthy());
const seat = (label: RegExp) => screen.getByLabelText(label);
/** Waits for the answer to read `action`: the verdict, not a walk button with the same word. */
const verdict = (action: string) =>
  waitFor(() =>
    expect(screen.getAllByText(action).some((text) => text.props['aria-live'] === 'polite')).toBe(
      true,
    ),
  );

const call = (seat: number): SeatAction => ({ seat, kind: 'call' });
// Heads-up with the button on the player: the player acts first before the flop, last after it.
const LIMPED: Stages = { preflop: [call(0), call(1)] };

describe('the table screen', () => {
  it('walks across a street, undoes back over it, and resumes from a bare launch', async () => {
    save('settings', { ...DEFAULT_SETTINGS, players: 2 });
    save('table', undefined);
    const router = await open('/table?hand=98s');
    await press('Call');
    await press('Check'); // the big blind closes the round
    await prompt('Seat 2: what did they do?');
    expect(screen.getByRole('tab', { name: 'Flop', selected: true })).toBeTruthy();
    expect(router.getSearchParams().hand).toBe('98s'); // the cards carry on to the flop
    await fireEvent.press(screen.getByLabelText('Undo the last seat'));
    await prompt('Seat 2: what did they do?');
    expect(screen.getByRole('tab', { name: 'Pre-flop', selected: true })).toBeTruthy();
    await press('Check');
    await cleanup();
    // A bare launch resumes the saved walk where it was, with no cards to read.
    const resumed = await open('/table');
    await prompt('Seat 2: what did they do?');
    expect(screen.getByRole('tab', { name: 'Flop', selected: true })).toBeTruthy();
    expect(resumed.getSearchParams().hand).toBeUndefined();
  });

  it('keeps each seat’s word: a check stays a check after a bet, a fold before the flop shows', async () => {
    const fold = (seat: number): SeatAction => ({ seat, kind: 'fold' });
    // Four players, button on the player: seat 3 folds, the rest see the flop.
    saveTable(4, {
      preflop: [fold(3), call(0), call(1), call(2)],
      flop: [call(1), call(2), { seat: 0, kind: 'raise', size: 'small' }],
    });
    await open('/table');
    await prompt('Seat 2: what did they do?');
    expect(seat(/^Seat 2, checked, to act/)).toBeTruthy();
    expect(seat(/^Seat 3, checked/)).toBeTruthy();
    expect(seat(/^Seat 4, folded/)).toBeTruthy();
    expect(seat(/^Your seat, dealer, bet/)).toBeTruthy();
  });

  it('drops the cards of a link from an earlier hand, and of one from before the data was cleared', async () => {
    saveTable(2, LIMPED);
    for (const walk of ['saved:2.7', 'other:3.7']) {
      const router = await open(`/table?hand=98s&board=Kh7h2c&walk=${walk}`);
      await waitFor(() => expect(router.getSearchParams().walk).toBe('saved:3.7'));
      expect(router.getSearchParams()).toMatchObject({ hand: undefined, board: undefined });
      await cleanup();
    }
    // The same hand at an earlier revision keeps its cards and drops only its turn.
    const router = await open('/table?hand=98s&pot=4&walk=saved:3.6');
    await waitFor(() => expect(router.getSearchParams().walk).toBe('saved:3.7'));
    expect(router.getSearchParams()).toMatchObject({ hand: '98s', pot: undefined });
  });

  it('loads a heads-up all-in then a Raise, saved with no format, as ended: shown, not reset', async () => {
    const preflop = [
      { seat: 0, kind: 'raise', size: 'allIn' },
      { seat: 1, kind: 'raise', size: 'small' },
    ];
    save('settings', { ...DEFAULT_SETTINGS, players: 2 });
    save('table', { players: 2, dealer: 0, hand: { stages: { preflop } }, handId: 'old:1' });
    await open('/table');
    await prompt('The hand is over');
    expect(screen.queryByText('Fold')).toBeNull();
    expect(seat(/^Seat 2, raised/)).toBeTruthy();
    expect(loadSaved('table')).toMatchObject({ hand: { stages: { preflop }, ended: true } });
    await press('New hand');
    await prompt('Seat 2: what did they do?'); // the button moved to seat 1, who acts first
  });

  it('drops a link with no walk to this device’s river once a walked hand is saved', async () => {
    saveTable(2, { ...LIMPED, flop: [call(1)] });
    const router = await open('/table?street=river&hole=AhQd&board=Kh7h2c4d9s&pot=3');
    await prompt('Your turn: what did you do?');
    expect(screen.getByRole('tab', { name: 'Flop', selected: true })).toBeTruthy();
    expect(router.getSearchParams()).toMatchObject({
      street: undefined,
      hole: undefined,
      board: undefined,
      pot: undefined,
    });
  });

  it('gives a small river bet no chip, and asks an all-in one whether it is over half the pot', async () => {
    const river = (size: 'small' | 'allIn') => ({
      ...LIMPED,
      flop: [call(1), call(0)],
      turn: [call(1), call(0)],
      river: [{ seat: 1, kind: 'raise' as const, size }],
    });
    saveTable(2, river('small'));
    await open('/table');
    await prompt('No advice for a bet of half the pot or less: it covers a bigger bet.');
    await cleanup();

    saveTable(2, river('allIn'));
    const router = await open('/table');
    await prompt('More than half the pot?');
    await press('No');
    await prompt('No advice for a bet of half the pot or less: it covers a bigger bet.');
    expect(router.getSearchParams().overHalf).toBe('no');
    // The question stays, so a wrong tap can be changed.
    await press('Yes');
    await prompt('Pick your two cards');
    expect(router.getSearchParams().overHalf).toBe('yes');
  });

  it('keeps New hand on a street picked from the row, and a tap on the same street keeps the pot', async () => {
    saveTable(2, {});
    const router = await open('/table?street=river&pot=3');
    await press('River');
    expect(router.getSearchParams().pot).toBe('3');
    await press('New hand');
    await waitFor(() => expect(router.getSearchParams().walk).not.toBe('saved:3.7'));
    expect(router.getSearchParams()).toMatchObject({ street: undefined, pot: undefined });
  });
  describe('after the flop, the player’s cards', () => {
    // The flop, with the big blind checked to the player.
    const onFlop = () => saveTable(2, { ...LIMPED, flop: [call(1)] });

    it('show one exact card as soon as it is picked, and give it back on a tap', async () => {
      onFlop();
      const router = await open('/table?hole=Ah&walk=saved:3.7');
      await fireEvent.press(screen.getByLabelText('Put back the Ace of hearts'));
      expect(router.getSearchParams().hole).toBeUndefined();
    });

    it('give a rank back on a tap, and ask for the exact cards in its place', async () => {
      onFlop();
      const router = await open('/table?hand=98s&walk=saved:3.7');
      await fireEvent.press(screen.getByLabelText('Put back the 9 of spades'));
      expect(router.getSearchParams().hand).toBe('8');
      await prompt('Pick your two cards');
    });

    it('go back to their ranks on a tap once exact, and the suits are asked again', async () => {
      onFlop();
      const router = await open('/table?hole=9h8h&walk=saved:3.7');
      await fireEvent.press(screen.getByLabelText('Put back the 9 of hearts'));
      expect(router.getSearchParams()).toMatchObject({ hand: '98s', hole: undefined });
      await prompt('Which suit are your cards?');
    });

    it('are asked for when an empty board slot is tapped before a turn needs them', async () => {
      onFlop();
      await open('/table?hand=98s&walk=saved:3.7');
      expect(screen.queryByText('Which suit are your cards?')).toBeNull();
      await fireEvent.press(screen.getAllByLabelText('Add a board card')[0]!);
      await prompt('Which suit are your cards?');
    });
  });

  describe('a bet on the flop or turn', () => {
    const facing = (size: 'small' | 'big' | 'allIn'): Stages => ({
      ...LIMPED,
      flop: [{ seat: 1, kind: 'raise', size }],
    });
    const BOTH = 'Call if you see both cards: your call is all-in, or no one else can bet again';

    it('answers a draw on a flop picked from the row, and says when both cards would call', async () => {
      saveTable(2, {});
      await open('/table?street=flop&hole=Ah9h&board=Kh7h2c&pot=2.5');
      await prompt('12 outs');
      await verdict('Fold');
      expect(screen.getByText(BOTH)).toBeTruthy();
      expect(
        screen.getByText('If you need to improve, and no one behind you raises.'),
      ).toBeTruthy();
      await cleanup();
      await open('/table?street=flop&hole=Ah9h&board=Kh7h2c&pot=3');
      await verdict('Call');
      expect(screen.queryByText(BOTH)).toBeNull();
    });

    it('prices both cards on a walked heads-up all-in, and only the next card from the row', async () => {
      saveTable(2, facing('allIn'));
      await open('/table?hole=9h8h&board=Kh7h2c&pot=3&walk=saved:3.7');
      await verdict('Call');
      expect(screen.getByText('If you need to improve, and these cards win.')).toBeTruthy();
      await cleanup();
      saveTable(2, {});
      await open('/table?street=flop&hole=9h8h&board=Kh7h2c&pot=3');
      await verdict('Fold');
      expect(screen.getByText(BOTH)).toBeTruthy();
    });

    it('asks for the suits when only the hand is known', async () => {
      saveTable(2, facing('small'));
      await open('/table?hand=A9s&walk=saved:3.7');
      await prompt('Which suit are your cards?');
    });

    it('prices a bet’s size where it settles the answer, and leaves it to the slider where not', async () => {
      // A Small bet prices at 3× or more, where 12 outs call (2.92).
      saveTable(2, facing('small'));
      await open('/table?hole=Ah9h&board=Kh7h2c&walk=saved:3.7');
      await prompt('Pot 3× your call');
      await verdict('Call');
      await cleanup();
      // 9 outs need 4.22 for the next card and 1.86 for both: a Small bet's 3× floor bounds both.
      saveTable(2, facing('small'));
      await open('/table?hole=9h8h&board=Kh7h2c&walk=saved:3.7');
      await prompt(
        'Call when the pot is 4.5× your call or more, if you need to improve, and these cards win. ' +
          'Call when the pot is 3× your call or more if you see both cards: your call is all-in, or no one else can bet again.',
      );
      await cleanup();
      // A Big bet prices below 3×, where a gutshot folds on one card (10.75) and on both (5.07).
      saveTable(2, facing('big'));
      await open('/table?hole=9s8d&board=Jc7h2d&walk=saved:3.7');
      await prompt('Pot 3× your call');
      await verdict('Fold');
      // A short stack's call is priced past the big bet's range: the slider moves there.
      await act(() => setParams({ pot: '11' }));
      await prompt('Pot 11× your call');
      await verdict('Call');
      await cleanup();
      // Facing a Big bet, 12 outs call above 2.92 and fold below: only the pot can say.
      saveTable(2, facing('big'));
      await open('/table?hole=Ah9h&board=Kh7h2c&walk=saved:3.7');
      await prompt(
        'Call when the pot is 3× your call or more, if you need to improve, and these cards win. ' +
          'Call when the pot is 1.5× your call or more if you see both cards: your call is all-in, or no one else can bet again.',
      );
    });

    it('adds the raise behind when a seat with chips acts after the player', async () => {
      // Three players, button on the player: seat 1 checks, seat 2 bets, seat 1 still owes.
      saveTable(3, {
        preflop: [call(0), call(1), call(2)],
        flop: [call(1), { seat: 2, kind: 'raise', size: 'small' }],
      });
      await open('/table?hole=Ah9h&board=Kh7h2c&walk=saved:3.7');
      await prompt('If you need to improve, and no one behind you raises.');
    });

    it('gives a side pot no answer three-way, and a pair or better of your own none either', async () => {
      saveTable(3, {
        preflop: [call(0), { seat: 1, kind: 'call', allIn: true }, call(2)],
        flop: [{ seat: 2, kind: 'raise', size: 'small' }],
      });
      await open('/table?hole=Ah9h&board=Kh7h2c&walk=saved:3.7');
      await prompt('No advice yet with a side pot.');
      await cleanup();
      saveTable(2, facing('big'));
      await open('/table?hole=AsKs&board=Kh7h2c&walk=saved:3.7');
      await prompt('No advice yet with a pair or better of your own.');
    });

    it('calls a turn gutshot at exactly its break-even', async () => {
      saveTable(2, {});
      await open('/table?street=turn&hole=9s8d&board=Jc7h2d4s&pot=10.5');
      await prompt('4 outs');
      await verdict('Call');
    });
  });
});
