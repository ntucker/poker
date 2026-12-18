import { Text } from '@reactive/silk-native';
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import type { Card } from '../../hands/cards';
import { dealOf } from '../../hands/exactCards';
import type { JudgedTable } from '../../opponents/traits';
import type { PlayedTable } from '../../table/hand';
import { CardsAsk } from '../../table/ui/CardsAsk';
import { BOARD_LENGTH, type TableView } from '../../table/ui/tableParams';
import { useBrand } from '../../theme/useBrand';
import { Note } from '../../ui/Note';
import { Segmented } from '../../ui/Segmented';
import { showdownOf } from '../range';
import { RIVER_BOARD, walkedBetAnswer } from '../river';
import { spotOf } from '../spot';
import { BetAnswerPanel } from './RiverBet';
import { NO_ADVICE_WORDS } from './wording';

export interface WalkedTurnProps {
  /** The saved table: a stand-in has no walk to read. */
  readonly table: PlayedTable & JudgedTable;
  readonly view: TableView;
  /** Whether the player tapped an empty board slot: the picker shows though no answer needs it. */
  readonly fill: boolean;
  readonly onCards: (hole: readonly Card[], board: readonly Card[]) => void;
}

/**
 * The player's turn after the flop in a walked hand: the river answer when the walk shows a big
 * bet from the one other player still in, asking only for the cards and the pot; else one line
 * saying what has no answer yet. Nothing on another seat's turn.
 */
export function WalkedTurn({ table, view, fill, onCards }: WalkedTurnProps) {
  const router = useRouter();
  const spot = spotOf(table.hand, table, yesOrNo(view.turn.overHalf));
  const ask = <CardsAsk {...view} boardLength={BOARD_LENGTH[view.street]} onCards={onCards} />;
  const deal = dealOf(view.hole, view.board, [RIVER_BOARD]);
  if (spot?.kind === 'riverBet' && !deal) return ask;
  return (
    <>
      {spot &&
        spot.kind !== 'riverBet' &&
        (spot.kind === 'noAdvice' ? (
          <Note>{NO_ADVICE_WORDS[spot.why]}</Note>
        ) : (
          <OverHalfQuestion onChange={(answer) => router.setParams({ overHalf: answer })} />
        ))}
      {spot?.kind === 'riverBet' && deal && (
        <BetAnswerPanel
          answer={walkedBetAnswer(view.turn.pot, showdownOf(deal), spot.bettor, table)}
          bettor={spot.bettor}
        />
      )}
      {fill && ask}
    </>
  );
}

function yesOrNo(param: string | undefined): 'yes' | 'no' | undefined {
  return param === 'yes' || param === 'no' ? param : undefined;
}

/** "More than half the pot?", asked once of an all-in river bet: the answer covers a big bet. */
function OverHalfQuestion({ onChange }: { onChange: (answer: 'yes' | 'no') => void }) {
  const brand = useBrand();
  return (
    <View style={styles.question}>
      <Text role="body" style={[styles.ask, { color: brand('text') }]}>
        More than half the pot?
      </Text>
      <Segmented
        label="More than half the pot?"
        value={undefined}
        onChange={onChange}
        segments={[
          { value: 'yes', label: 'Yes' },
          { value: 'no', label: 'No' },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  question: { gap: 6 },
  ask: { fontWeight: '600' },
});
