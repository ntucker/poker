import { afterEach, describe, expect, it } from '@jest/globals';
import {
  cleanup,
  fireEvent,
  renderRouter,
  screen,
  testRouter,
  waitFor,
} from 'expo-router/testing-library';
import { Text } from 'react-native';

import { AppChrome } from './AppChrome';

// Cleanup is async: an unmount left running overlaps the next render.
afterEach(() => cleanup());

/** A stand-in page for each tool, in its frame. */
const page = (area: 'Hands' | 'Table' | 'Outs') =>
  function Page() {
    return (
      <AppChrome area={area}>
        <Text>{area} page</Text>
      </AppChrome>
    );
  };

const routes = { index: page('Hands'), 'table/index': page('Table'), 'outs/index': page('Outs') };
const tab = (label: string) => fireEvent.press(screen.getByRole('tab', { name: label }));

describe('the bottom nav', () => {
  it('goes back to the table as it was left, with its cards', async () => {
    const router = await renderRouter(routes, { initialUrl: '/table?hand=98s&walk=h%3A4.2' });
    await tab('Hands');
    await waitFor(() => expect(router.getPathname()).toBe('/'));
    await tab('Outs');
    await tab('Table');
    await waitFor(() => expect(router.getPathname()).toBe('/table'));
    expect(router.getSearchParams()).toEqual({ hand: '98s', walk: 'h:4.2' });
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
});
