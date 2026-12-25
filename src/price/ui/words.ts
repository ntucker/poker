import type { Action, FactorWords } from '../../decision/decision';

/** What "the pot" means in every pot-priced answer. */
export const POT_MEANS =
  'The pot is everything you can win: the middle plus every bet this round, before your call. ' +
  'Players still to act after you are not counted.';

/**
 * A pot multiple as a number: up to three decimals, so a price from a link that sits just
 * past a break-even (2.92 against 2.917) never reads the same as one just short of it.
 */
export function multipleText(multiple: number): string {
  return String(Number(multiple.toFixed(3)));
}

/** The row for a pot the player entered: "Pot 3× your call". */
export function potRowWords(multiple: number): string {
  return `Pot ${multipleText(multiple)}× your call`;
}

/** The line for the pot where the answer turns to `action`, on the side where it holds. */
export function potFlipWords(action: Action, multiple: number): string {
  return action === 'call'
    ? `Call when the pot is ${multipleText(multiple)}× your call or more`
    : `Fold when the pot is ${multipleText(multiple)}× your call or less`;
}

/** The words for the `potMultiple` factor, in every answer priced by the pot. */
export function potWords<Input>(): FactorWords<Input, number, 'potMultiple'> {
  return {
    row: (result) => potRowWords(result.value),
    flip: (_result, flip) => potFlipWords(flip.verdict.action, flip.value),
  };
}
