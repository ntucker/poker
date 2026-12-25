import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from '@jest/globals';

import info from '../../assets/models/cards.json';
import { formatCards } from '../hands/exactCards';
import { cardOfName } from './cardNames';
import { CARD_MODEL } from './model';

describe('the card model', () => {
  it('names each of the 52 cards once', () => {
    const cards = info.names.map((name) => formatCards([cardOfName(name)]));
    expect(new Set(cards).size).toBe(52);
    expect(cards).toHaveLength(52);
  });

  it("lists its classes in the order the web model's own metadata gives", () => {
    // The ONNX export stores its class names as a Python dict: {0: '10C', 1: '10D', ...}.
    const file = readFileSync(join(__dirname, '../../public/models/cards.onnx')).toString('latin1');
    const dict = /\{\d+: '[^}]*\}/.exec(file)?.[0];
    const pairs = [...(dict ?? '').matchAll(/(\d+): '([^']+)'/g)]
      .map(([, id, name]) => [Number(id), name] as const)
      .sort(([a], [b]) => a - b);
    expect(pairs).toEqual(info.names.map((name, id) => [id, name]));
  });

  it("reads the model's output with the class names from its file", () => {
    const output = new Float32Array(4 + info.names.length);
    output.set([100, 100, 20, 20]);
    const tenOfHearts = info.names.indexOf('10H');
    expect(tenOfHearts).toBeGreaterThanOrEqual(0);
    output[4 + tenOfHearts] = 0.9;
    expect(CARD_MODEL.read(output)).toEqual([{ rank: 'T', suit: 'h' }]);
  });
});
