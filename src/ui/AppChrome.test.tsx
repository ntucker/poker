import { afterEach, describe, expect, it } from '@jest/globals';
import {
  cleanup,
  fireEvent,
  renderRouter,
  screen,
  testRouter,
  waitFor,
} from 'expo-router/testing-library';
import { Slot, Stack } from 'expo-router';
import { Text } from 'react-native';

import { AppChrome } from './AppChrome';

// Cleanup is async: an unmount left running overlaps the next render.
afterEach(() => cleanup());

/** Each tool's layout, framed as the app's are, around a stand-in page. */
const layout = (area: 'Hands' | 'Table' | 'Outs') =>
  function Layout() {
    return (
      <AppChrome area={area}>
        <Slot />
      </AppChrome>
    );
  };
const page = (area: string) =>
  function Page() {
    return <Text>{area} page</Text>;
  };

const routes = {
  // The root stack, as in src/app/_layout.tsx: a pushed page leaves the one under it mounted.
  _layout: () => <Stack screenOptions={{ headerShown: false }} />,
  '(hands)/_layout': layout('Hands'),
  '(hands)/index': page('Hands'),
  'table/_layout': layout('Table'),
  'table/index': page('Table'),
  'outs/_layout': layout('Outs'),
  'outs/index': page('Outs'),
};
const tab = (label: string) => fireEvent.press(screen.getByRole('tab', { name: label }));

describe('the bottom nav', () => {
  it('goes back to the table as it was left, with its cards', async () => {
    const router = await renderRouter(routes, { initialUrl: '/table?hand=98s&walk=h%3A4.2' });
    await testRouter.setParams({ hand: 'AKo', walk: 'h:4.3' });
    await tab('Hands');
    await waitFor(() => expect(router.getPathname()).toBe('/'));
    await tab('Outs');
    await tab('Table');
    await waitFor(() => expect(router.getPathname()).toBe('/table'));
    expect(router.getSearchParams()).toEqual({ hand: 'AKo', walk: 'h:4.3' });
  });

  it('keeps the table as it is when its own tab is tapped', async () => {
    const router = await renderRouter(routes, { initialUrl: '/table?hand=98s' });
    await testRouter.setParams({ hand: 'AKo' });
    await tab('Table');
    expect(router.getSearchParams()).toEqual({ hand: 'AKo' });
  });

  it('goes back to the table straight from the Outs tab', async () => {
    const router = await renderRouter(routes, { initialUrl: '/table?hand=QJs' });
    await tab('Outs');
    await waitFor(() => expect(router.getPathname()).toBe('/outs'));
    await tab('Table');
    await waitFor(() => expect(router.getPathname()).toBe('/table'));
    expect(router.getSearchParams()).toEqual({ hand: 'QJs' });
  });

  it('goes back to the table, not the page opened over it', async () => {
    const router = await renderRouter(routes, { initialUrl: '/table?hand=98s' });
    // A link opened while the app runs pushes its page, so the table stays mounted underneath.
    await testRouter.push('/outs?draw=flush');
    await testRouter.setParams({ draw: 'inside' });
    await tab('Table');
    await waitFor(() => expect(router.getPathname()).toBe('/table'));
    expect(router.getSearchParams()).toEqual({ hand: '98s' });
  });
});
