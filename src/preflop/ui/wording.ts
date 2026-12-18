import type { FactorWords, Verdict, Wording } from '../../decision/decision';
import { ACTION_LABEL } from '../../decision/ui/actionLabel';
import { rowWords } from '../../decision/ui/rowWords';
import { kindOf } from '../../hands/categorize';
import { isRaised, raiserIn } from '../../table/situation';
import type { RaiseSize } from '../../table/size';
import { RAISES_WORDS } from '../../opponents/ui/traitWords';
import { seatName } from '../../table/ui/seatName';
import type { PreflopFactorId, PreflopFactors, PreflopInput } from '../decide';
import {
  DEEP_STACK_BLINDS,
  OPEN_BLINDS,
  OPEN_PER_CALLER_BLINDS,
  RERAISE_PER_CALLER_TIMES,
  RERAISE_TIMES,
  SMALL_RAISE_MAX_BLINDS,
  SMALL_RERAISE_MAX_TIMES,
} from '../policy';

/** "Raise to 5" (blinds, as the chips say), "Raise to 3× theirs", "Call". */
export function verdictWords(verdict: Verdict): string {
  const { size } = verdict;
  if (!size) return ACTION_LABEL[verdict.action];
  return 'blinds' in size ? `Raise to ${size.blinds}` : `Raise to ${size.timesTheirRaise}× theirs`;
}

/** One value of each factor, as a condition: "the raise is bigger", "2 players called". */
function valueWords(input: PreflopInput): {
  readonly [Id in PreflopFactorId]: (value: PreflopFactors[Id]) => string;
} {
  return {
    size: (size) => sizeWords(size, input),
    stack: (stack) =>
      stack === 'deep'
        ? `you and the raiser each have ${DEEP_STACK_BLINDS} blinds or more`
        : `you or the raiser have under ${DEEP_STACK_BLINDS} blinds`,
    raises: (level) => `${raiserName(input)} ${RAISES_WORDS.phrase[level]}`,
    callers: (count) => callersWords(count, input),
    behind: (count) => `${count} ${count === 1 ? 'player' : 'players'} behind you`,
  };
}

/** A row naming the value used, and a line naming the value that flips the answer. */
function conditionWords<Value, Id extends PreflopFactorId>(
  words: (value: Value) => string,
): FactorWords<PreflopInput, Value, Id> {
  return {
    row: (result) => rowWords(words(result.value), result.assumed),
    flip: (_result, flip) => `If ${words(flip.value)}: ${thenWords(flip.verdict)}`,
  };
}

/** The verdict after a flip, as the end of a line: "fold", "raise to 5". */
function thenWords(verdict: Verdict): string {
  return verdictWords(verdict).toLowerCase();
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
export function preflopWording(input: PreflopInput): Wording<PreflopInput, PreflopFactors> {
  const kind = kindOf(input.hand);
  const words = valueWords(input);
  return {
    verdict(decision) {
      return verdictWords(decision.verdict);
    },
    factors: {
      size: conditionWords(words.size),
      stack: conditionWords(words.stack),
      raises: conditionWords(words.raises),
      callers: conditionWords(words.callers),
      behind: {
        ...conditionWords(words.behind),
        flip(result, flip) {
          // Opening rules only narrow with more players behind, so the line holds past the flip.
          const more = flip.value > result.value ? 'more' : 'fewer';
          return `With ${flip.value} or ${more} players behind: ${thenWords(flip.verdict)}`;
        },
      },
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
