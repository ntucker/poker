import { useController } from '@data-client/react';
import { useRouter } from 'expo-router';

import { AnswerPanel } from '../../decision/ui/AnswerPanel';
import { PotSlider } from '../../price/ui/PotSlider';
import { setTraits } from '../../resources/TableSession';
import { WhichSeat } from '../../table/ui/WhichSeat';
import { Note } from '../../ui/Note';
import type { BetAnswer } from '../river';
import { facingBetWording, neededWords } from './wording';

/** The pot on a slider, then the answer: what pot calls until it is set, the action once it is. */
export function BetAnswerPanel({
  answer,
  bettor,
}: {
  answer: BetAnswer;
  bettor: number | undefined;
}) {
  const ctrl = useController();
  const router = useRouter();
  const { input, decision, steps, needed, whichSeat } = answer;
  return (
    <>
      <PotSlider multiple={input.multiple} steps={steps} needed={needed} />
      {input.multiple === undefined ? (
        <Note>{neededWords(needed ?? Infinity)}</Note>
      ) : (
        <AnswerPanel
          decision={decision}
          wording={facingBetWording(bettor)}
          onFlip={(next) => {
            const save = answer.saveFor(next);
            if ('traits' in save) ctrl.fetch(setTraits, save.traits);
            else router.setParams(save);
          }}
          canFlip={answer.canFlip}
        >
          {whichSeat && (
            <WhichSeat
              question="Which seat bet?"
              seats={whichSeat}
              chosen={bettor}
              onChange={(seat) => router.setParams({ bettor: String(seat) })}
            />
          )}
        </AnswerPanel>
      )}
    </>
  );
}
