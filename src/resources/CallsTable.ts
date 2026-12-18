import { Endpoint } from '@data-client/endpoint';

import { decodeCalls } from '../opponents/math/callsFile';
import { readBundledFile } from '../assets/bundledFile';

/* eslint-disable-next-line @typescript-eslint/no-require-imports -- a bundled asset, like flop/files.ts */
const CALLS_FILE: number = require('../opponents/math/calls.bin');

/**
 * The calls table (`CallsTable`): what calling each presented range is worth to each opponent
 * hand. Loaded from the app's own files when first asked, and kept for the session.
 */
export const getCallsTable = new Endpoint(
  async () => decodeCalls(new Uint8Array(await readBundledFile(CALLS_FILE))),
  { name: 'getCallsTable', dataExpiryLength: Infinity },
);
