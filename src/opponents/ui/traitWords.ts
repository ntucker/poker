import type { BluffsBigLevel, RaisesLevel, Trait, TraitId } from '../traits';
import { BLUFFS_BIG, RAISES } from '../traits';

/** How a trait reads on screen: the question the seat sheet asks, and each level. */
export interface TraitWords<Level extends string> {
  readonly trait: Trait<Level, TraitId>;
  readonly question: string;
  /** A level on its own button: "A lot". */
  readonly label: Readonly<Record<Level, string>>;
  /** A level after a seat's name: "raises a lot". */
  readonly phrase: Readonly<Record<Level, string>>;
}

export const RAISES_WORDS: TraitWords<RaisesLevel> = {
  trait: RAISES,
  question: 'Raises how often?',
  label: { rarely: 'Rarely', sometimes: 'Sometimes', aLot: 'A lot' },
  phrase: { rarely: 'rarely raises', sometimes: 'raises sometimes', aLot: 'raises a lot' },
};

export const BLUFFS_BIG_WORDS: TraitWords<BluffsBigLevel> = {
  trait: BLUFFS_BIG,
  question: 'Bluffs when betting big?',
  label: { rarely: 'Rarely', sometimes: 'Sometimes', often: 'Often' },
  phrase: {
    rarely: 'rarely bluffs a big bet',
    sometimes: 'sometimes bluffs a big bet',
    often: 'often bluffs a big bet',
  },
};
