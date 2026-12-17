import type { Verdict, Wording } from '../../decision/decision';
import { ACTION_LABEL } from '../../decision/ui/actionLabel';
import { rowWords } from '../../decision/ui/rowWords';
import { kindOf } from '../../hands/categorize';
import { isRaised, raiserIn } from '../../table/situation';
import type { RaiseSize } from '../../table/size';
import type { RaisesLevel } from '../../opponents/traits';
import { RAISES_WORDS } from '../../opponents/ui/traitWords';
import { seatName } from '../../table/ui/seatName';
import type { PreflopFactorId, PreflopInput } from '../decide';
import {
  DEEP_STACK_BLINDS,
  OPEN_BLINDS,
  OPEN_PER_CALLER_BLINDS,
  RERAISE_PER_CALLER_TIMES,
  RERAISE_TIMES,
  SMALL_RAISE_MAX_BLINDS,
  SMALL_RERAISE_MAX_TIMES,
  type StackDepth,
} from '../policy';

/** "Raise to 5" (blinds, as the chips say), "Raise to 3× theirs", "Call". */
export function verdictWords(verdict: Verdict): string {
  const { size } = verdict;
  if (!size) return ACTION_LABEL[verdict.action];
  return 'blinds' in size ? `Raise to ${size.blinds}` : `Raise to ${size.timesTheirRaise}× theirs`;
}

/** One value of a factor, as a condition: "the raise is bigger", "2 players called". */
function valueWords(factor: PreflopFactorId, value: unknown, input: PreflopInput): string {
  switch (factor) {
    case 'size':
      return sizeWords(value as RaiseSize, input);
    case 'stack':
      return (value as StackDepth) === 'deep'
        ? `you and the raiser each have ${DEEP_STACK_BLINDS} blinds or more`
        : `you or the raiser have under ${DEEP_STACK_BLINDS} blinds`;
    case 'raises':
      return `${raiserName(input)} ${RAISES_WORDS.phrase[value as RaisesLevel]}`;
    case 'callers':
      return callersWords(value as number, input);
    case 'behind':
      return `${value as number} ${(value as number) === 1 ? 'player' : 'players'} behind you`;
    default:
      // Unreachable while ids are typed; fails loudly if a cast lets another through.
      throw new Error(`No words for the factor "${factor satisfies never}"`);
  }
}

/** The raiser by seat once it is known: "seat 4", else "the raiser". */
function raiserName(input: PreflopInput): string {
  const raiser = raiserIn(input.situation);
  return raiser === undefined ? 'the raiser' : seatName(raiser).toLowerCase();
}

/**
 * Where a small raise ends, in the unit the rules draw it: blinds for a first raise, times the
 * raise before for a re-raise, named `before` ("the raise before", "theirs").
 */
export function smallRaiseLine(reraise: boolean, before = 'the raise before'): string {
  return reraise ? `${SMALL_RERAISE_MAX_TIMES}× ${before}` : `${SMALL_RAISE_MAX_BLINDS} blinds`;
}

function sizeWords(size: RaiseSize, input: PreflopInput): string {
  if (size === 'allIn') return 'it is an all-in';
  const small = smallRaiseLine(input.situation.kind === 'reraise');
  return size === 'small' ? `the raise is ${small} or less` : `the raise is over ${small}`;
}

function callersWords(count: number, input: PreflopInput): string {
  const who = count === 0 ? 'nobody' : count === 1 ? '1 player' : `${count} players`;
  return isRaised(input.situation) ? `${who} called the raise` : `${who} called`;
}

/**
 * The words for the answer to `input`. Rows name the value the answer used, marked when the
 * player didn't enter it; lines name the value that changes the answer. The hand's kind and the
 * sizing rules sit behind the info button.
 */
export function preflopWording(input: PreflopInput): Wording<PreflopInput, PreflopFactorId> {
  const kind = kindOf(input.hand);
  return {
    verdict(decision) {
      return verdictWords(decision.verdict);
    },
    factor(result) {
      const words = valueWords(result.factor.id, result.value, input);
      return rowWords(words, result.assumed);
    },
    flip(result, flip) {
      const then = verdictWords(flip.verdict).toLowerCase();
      if (result.factor.id === 'behind') {
        // Opening rules only narrow with more players behind, so the line holds past the flip.
        const more = (flip.value as number) > (result.value as number);
        return `With ${flip.value as number} or ${more ? 'more' : 'fewer'} players behind: ${then}`;
      }
      return `If ${valueWords(result.factor.id, flip.value, input)}: ${then}`;
    },
    detail() {
      return (
        `${kind.label}: ${kind.reason}. ` +
        `Raises are ${OPEN_BLINDS} blinds plus ${OPEN_PER_CALLER_BLINDS} per caller, and over a ` +
        `raise ${RERAISE_TIMES}× it plus ${RERAISE_PER_CALLER_TIMES}× per caller. ` +
        'The ranges are standard full-table charts, on the tight side.'
      );
    },
  };
}
