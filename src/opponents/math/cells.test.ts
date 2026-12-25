import { describe, expect, it } from '@jest/globals';

import { cellOf, cellParts } from './cells';

describe('cellParts', () => {
  it('reads back the cell cellOf made', () => {
    const parts = { player: [5, 2, 3], opponent: [7, 0, 1], result: 1 } as const;
    expect(cellParts(cellOf(parts.player, parts.opponent, parts.result))).toEqual(parts);
  });
});
