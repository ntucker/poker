import { describe, expect, it, jest } from '@jest/globals';
import { renderDataHook } from '@data-client/test';
import { waitFor } from '@testing-library/react-native';

import { DEFAULT_SETTINGS } from '../../resources/Settings';
import { save } from '../../storage/device';
import { useTable } from './useTable';

jest.mock('expo-sqlite/localStorage/install', () => ({}));

describe('useTable', () => {
  it('is a stand-in that takes no changes until the saved table and its actions are read', async () => {
    save('settings', { ...DEFAULT_SETTINGS, players: 3 });
    const actions = [{ seat: 2, kind: 'call' }]; // the dealer acts first at three players
    save('table', { players: 3, dealer: 2, hand: { stages: { preflop: actions } } });

    const { result } = renderDataHook(() => useTable());
    expect(result.current.ready).toBe(false);

    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.table).toMatchObject({
      players: 3,
      dealer: 2,
      hand: { stages: { preflop: actions } },
    });
  });
});
