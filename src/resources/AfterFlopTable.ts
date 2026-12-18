import { Endpoint } from '@data-client/endpoint';

import { FLOP_FILES } from '../opponents/math/flop/files';
import { decodeTable } from '../opponents/math/tableFile';
import { readBundledFile } from '../storage/bundledFile';

/**
 * One hand's after-flop table (`AfterFlopTable`), loaded from the app's own files only when a
 * hand needs it, and kept for the rest of the session. Keyed by the hand, so an answer can only
 * read the table of the hand it was asked for.
 */
export const getAfterFlopTable = new Endpoint(
  async ({ hand }: { hand: string }) => {
    const file = FLOP_FILES[hand];
    if (file === undefined) throw new Error(`no after-flop table for ${hand}`);
    const table = decodeTable(new Uint8Array(await readBundledFile(file)));
    if (table.hand !== hand) throw new Error(`${hand}'s file holds ${table.hand}`);
    return table;
  },
  { name: 'getAfterFlopTable', dataExpiryLength: Infinity },
);
