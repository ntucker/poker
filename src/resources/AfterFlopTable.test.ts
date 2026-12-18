import { describe, expect, it, jest } from '@jest/globals';

import { getAfterFlopTable } from './AfterFlopTable';

// Jest gives every asset the same stand-in (__mocks__/binAsset.js), so here each hand names the file it reads from disk.
// AA's points at KK's file; T9x has none.
jest.mock('../opponents/math/flop/files', () => ({ FLOP_FILES: { T9s: 'T9s', AA: 'KK' } }));
jest.mock('../assets/bundledFile', () => ({
  readBundledFile: async (file: string) =>
    jest
      .requireActual<typeof import('node:fs')>('node:fs')
      .readFileSync(`${__dirname}/../opponents/math/flop/${file}.bin`),
}));

describe('getAfterFlopTable', () => {
  it("loads the asked hand's table", async () => {
    const table = await getAfterFlopTable({ hand: 'T9s' });
    expect(table.hand).toBe('T9s');
  });

  it('fails for a hand that has no table', async () => {
    await expect(getAfterFlopTable({ hand: 'T9x' })).rejects.toThrow('no after-flop table');
    await expect(getAfterFlopTable({ hand: 'constructor' })).rejects.toThrow('no after-flop table');
  });

  it("fails when a hand's file holds another hand", async () => {
    await expect(getAfterFlopTable({ hand: 'AA' })).rejects.toThrow("AA's file holds KK");
  });
});
