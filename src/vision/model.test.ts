import { describe, expect, it } from '@jest/globals';

import info from '../../assets/models/cards.json';
import { CARD_MODEL } from './model';

describe('CARD_MODEL.read', () => {
  it("reads the model's output with the class names from its file", () => {
    const classes = info.names.length;
    const boxes = 1;
    const output = new Float32Array((4 + classes) * boxes);
    output.set([100, 100, 20, 20]);
    output[4 + info.names.indexOf('10H')] = 0.9;
    expect(CARD_MODEL.read(output)).toEqual([{ rank: 'T', suit: 'h' }]);
  });
});
