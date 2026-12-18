import { describe, expect, it } from '@jest/globals';

import { decisionOf, type Verdict } from '../decision/decision';
import {
  NO_TRAITS,
  RAISES,
  traitFactor,
  traitsFrom,
  withTraits,
  type RaisesLevel,
  type Trait,
} from './traits';

describe('seat traits', () => {
  it('only take an id that seats save', () => {
    // The type check is the test: a trait no seat saves fails where it is declared.
    // @ts-expect-error `madeUp` is not a TraitId.
    const madeUp: Trait<'x', 'madeUp'> = { id: 'madeUp', levels: ['x', 'x', 'x'], fallback: 'x' };
    expect(madeUp.id).toBe('madeUp');
  });

  it('set and clear one trait of a seat, dropping a seat left with none', () => {
    const set = withTraits(NO_TRAITS, 3, { raises: 'aLot' });
    expect(withTraits(set, 3, { bluffsBig: 'often' })).toEqual({
      3: { raises: 'aLot', bluffsBig: 'often' },
    });
    expect(withTraits(set, 3, { raises: undefined })).toEqual({});
  });

  it('read back only seats the table has, other than the player’s', () => {
    expect(traitsFrom({ 0: { raises: 'aLot' }, 2: { raises: 'rarely' } }, { players: 2 })).toEqual(
      {},
    );
    expect(traitsFrom('junk', { players: 9 })).toEqual({});
  });

  it('become a factor whose flips follow the levels in order', () => {
    type Input = { raises?: RaisesLevel };
    const factor = traitFactor(
      RAISES,
      (input: Input) => input.raises,
      (input, raises) => ({ ...input, raises }),
    );
    // The factor keeps the trait's id type, so a misspelled id fails the type check.
    const id: 'raises' = factor.id;
    expect(id).toBe('raises');
    const decide = ({ raises }: Input): Verdict => ({
      action: raises === 'aLot' ? 'raise' : 'call',
    });
    const [result] = decisionOf(decide, {}, [factor], {}).factors;
    expect(result).toMatchObject({ value: 'sometimes', assumed: true });
    expect(result!.flips.map((flip) => flip.value)).toEqual(['aLot']);
  });
});
