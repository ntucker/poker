import {
  decisionOf,
  valueOf,
  type Decision,
  type Factor,
  type Verdict,
} from '../decision/decision';
import { FLOP_UNSEEN, TURN_UNSEEN } from './draws';
import { multipleNeeded } from './price';

/** A draw to price: its outs and, when the screen has it, the pot as a multiple of the call. */
export interface DrawInput {
  readonly outs: number;
  readonly multiple?: number;
}

/** 1 to 30 in steps of 0.1, built from integers so each value is the literal it reads as. */
const MULTIPLES = Array.from({ length: 291 }, (_, i) => (10 + i) / 10);

/**
 * The pot as a multiple of the call. Unset, it is the largest value, where any draw calls, so
 * the flip is the largest pot that folds.
 */
const potMultiple: Factor<DrawInput, number> = {
  id: 'potMultiple',
  values: MULTIPLES,
  ordered: true,
  fallback: 30,
  get(input) {
    return input.multiple;
  },
  set(input, multiple) {
    return { ...input, multiple };
  },
};

/**
 * Call when the pot pays for the draw on the next card. With no street known it prices the flop,
 * the larger multiple, so it is safe on the turn too.
 */
function decide(input: DrawInput): Verdict {
  return {
    action: valueOf(potMultiple, input) >= neededOn(input.outs, FLOP_UNSEEN) ? 'call' : 'fold',
  };
}

/** The pot multiple a call on the next card needs, with `unseen` cards it may come from. */
function neededOn(outs: number, unseen: number): number {
  return multipleNeeded(outs / unseen);
}

/** The answer for a draw: call or fold at the price, and the pot multiple that would flip it. */
export function decideDraw(outs: number, multiple?: number): Decision<DrawInput> {
  return decisionOf(
    decide,
    { outs, multiple },
    [potMultiple],
    [
      { id: 'flopNeeded', value: neededOn(outs, FLOP_UNSEEN) },
      { id: 'turnNeeded', value: neededOn(outs, TURN_UNSEEN) },
    ],
  );
}
