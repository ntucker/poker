import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { DataProvider } from '@data-client/react';
import { Slot, Stack } from 'expo-router';
import {
  act,
  cleanup,
  fireEvent,
  renderRouter,
  screen,
  testRouter,
} from 'expo-router/testing-library';

import Lookup from '../../app/(hands)/index';
import { PlayerRow } from '../../players/PlayerRow';
import { AppChrome } from '../../ui/AppChrome';
import { TableScreen } from './TableScreen';

jest.mock('expo-sqlite/localStorage/install', () => ({}));
// The seat sheet is a Silk dialog, which the test stand-in for Silk doesn't draw.
jest.mock('./SeatSheet', () => ({ SeatSheet: () => null }));

// Cleanup is async: an unmount left running overlaps the next render.
afterEach(() => cleanup());

/** A tool's layout as in src/app: the frame, the player count, then the page. */
const layout = (area: 'Hands' | 'Table') =>
  function Layout() {
    return (
      <AppChrome area={area}>
        <PlayerRow />
        <Slot />
      </AppChrome>
    );
  };

// The app's routes for Hands' lookup and the table, under the root stack of src/app/_layout.tsx.
const routes = {
  _layout: () => (
    <DataProvider>
      <Stack screenOptions={{ headerShown: false }} />
    </DataProvider>
  ),
  '(hands)/_layout': layout('Hands'),
  '(hands)/index': Lookup,
  'table/_layout': layout('Table'),
  'table/index': TableScreen,
};

/** Lets the saved table load and the page write its params back. */
const settle = async () => {
  for (let i = 0; i < 5; i++) await act(() => jest.advanceTimersByTimeAsync(100));
};
const press = async (element: Parameters<typeof fireEvent.press>[0]) => {
  await fireEvent.press(element);
  await settle();
};

describe('the Table tab', () => {
  it('drops cards from a lookup link once the player count starts a new hand', async () => {
    const router = await renderRouter(routes, { initialUrl: '/table?hand=98s' });
    await settle();
    await press(screen.getByRole('tab', { name: 'Hands' }));
    await testRouter.setParams({ hand: 'JTo' });
    await settle();
    // The link pushes the table over the lookup, which stays mounted underneath.
    await press(screen.getByRole('link', { name: /When do I play/ }));
    expect(router.getSearchParams()).toMatchObject({ hand: 'JTo', walk: expect.any(String) });
    await press(screen.getByRole('tab', { name: 'Hands' }));
    await press(screen.getByLabelText('6 players'));
    await press(screen.getByRole('tab', { name: 'Table' }));
    expect(router.getPathname()).toBe('/table');
    expect(router.getSearchParams().hand).toBeUndefined();
    expect(screen.queryAllByLabelText(/Put back/)).toHaveLength(0);
  });
});
