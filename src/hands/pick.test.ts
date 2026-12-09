import { describe, expect, it } from '@jest/globals';

import { handName } from './cards';
import {
  EMPTY_PICK,
  formatPick,
  parsePick,
  pickCards,
  pickedHand,
  withoutCard,
  withRank,
} from './pick';

describe('pick', () => {
  it('reads and writes the hand search param', () => {
    for (const param of ['', '7', '7o', '76s', '76o', '77']) {
      expect(formatPick(parsePick(param))).toBe(param);
    }
    expect(parsePick('ZZ')).toBe(EMPTY_PICK);
    expect(parsePick(['7'])).toBe(EMPTY_PICK);
  });

  it('fills two cards, then starts over', () => {
    let pick = withRank(EMPTY_PICK, '7');
    pick = withRank(pick, '6');
    expect(handName(pickedHand(pick)!)).toBe('76s');
    expect(withRank(pick, 'A').ranks).toEqual(['A']);
    expect(withoutCard(pick, 0).ranks).toEqual(['6']);
  });

  it('draws suited picks in one suit and others in two', () => {
    expect(pickCards(parsePick('76s')).map((c) => c?.suit)).toEqual(['s', 's']);
    expect(pickCards(parsePick('76o')).map((c) => c?.suit)).toEqual(['s', 'h']);
    expect(pickCards(parsePick('77')).map((c) => c?.suit)).toEqual(['s', 'h']);
    expect(pickCards(parsePick('7'))[1]).toBeUndefined();
  });
});
