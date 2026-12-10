import { describe, expect, it, jest } from '@jest/globals';

import { loadSaved, save } from '../storage/device';
import { getSettings, setPlayers } from './Settings';

jest.mock('expo-sqlite/localStorage/install', () => ({}));

describe('settings', () => {
  it('keeps the playability weight apart from the player count', async () => {
    save('settings', { players: 4, playabilityWeight: 0.5 });
    expect(await getSettings()).toMatchObject({ players: 4, playabilityWeight: 0.5 });
    await setPlayers({ players: 6 });
    expect(loadSaved('settings')).toEqual({ players: 6, playabilityWeight: 0.5 });
  });

  it('falls back to the defaults for values it does not recognise', async () => {
    save('settings', { players: 12, playabilityWeight: 'lots' });
    expect(await getSettings()).toMatchObject({ players: 9, playabilityWeight: 1 });
  });
});
