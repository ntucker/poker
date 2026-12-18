import { describe, expect, it, jest } from '@jest/globals';

import { getAfterFlopTable } from './AfterFlopTable';

// Jest gives every asset the same stand-in, so each hand's file is named by its key here and
// read from disk in place of the app's asset loader.
jest.mock('../opponents/math/flop/files', () => ({
  FLOP_FILES: new Proxy({}, { get: (_, hand) => (hand === 'T9x' ? undefined : hand) }),
}));
jest.mock('../storage/bundledFile', () => ({
  readBundledFile: async (hand: string) =>
    jest
      .requireActual<typeof import('node:fs')>('node:fs')
      .readFileSync(`${__dirname}/../opponents/math/flop/${hand === 'AA' ? 'KK' : hand}.bin`),
}));

describe('getAfterFlopTable', () => {
  it("loads the asked hand's table", async () => {
    const table = await getAfterFlopTable({ hand: 'T9s' });
    expect(table.hand).toBe('T9s');
  });

  it('fails for a hand that has no table', async () => {
    await expect(getAfterFlopTable({ hand: 'T9x' })).rejects.toThrow('no after-flop table');
  });

  it("fails when a hand's file holds another hand", async () => {
    await expect(getAfterFlopTable({ hand: 'AA' })).rejects.toThrow("AA's file holds KK");
  });
});
