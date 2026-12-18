import { Button, Pressable, Text } from '@reactive/silk-native';
import { useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { ACTION_LABEL } from '../../decision/ui/actionLabel';
import { smallRaiseLine } from '../../preflop/ui/wording';
import { useBrand } from '../../theme/useBrand';
import { UndoIcon } from '../../ui/icons';
import {
  currentStreet,
  lastRaise,
  restChecks,
  STREETS,
  turnOf,
  type Move,
  type PlayedTable,
  type Turn,
} from '../hand';
import { RAISE_SIZES, SMALL_BET_LINE, type RaiseSize } from '../size';
import { HERO } from '../table';
import { seatName } from './seatName';

export interface SeatWalkProps {
  readonly table: PlayedTable;
  /** Nothing can be entered yet: the saved table hasn't been read. */
  readonly disabled: boolean;
  readonly onMove: (move: Move) => void;
  readonly onRestFold: () => void;
  readonly onUndo: () => void;
  /** Starts the next hand: always one tap away, and the next step once the walk is over. */
  readonly onNewHand: () => void;
}

/**
 * The hand entered seat by seat, in betting order, street by street: what the seat to act did, a
 * raise's size in the buckets the rules compare, every seat before the player folding or checking
 * at once, and undo. Once the walk is over, New hand.
 */
export function SeatWalk({
  table,
  disabled,
  onMove,
  onRestFold,
  onUndo,
  onNewHand,
}: SeatWalkProps) {
  const brand = useBrand();
  const { hand } = table;
  // The size step closes when a size is picked, on Back and on undo (Rest is hidden while it is
  // open), and as soon as the table changes from elsewhere: a new hand or a moved dealer button,
  // another player count, or a seat entered or taken back.
  const [sizing, setSizing] = useState(false);
  const entered = STREETS.reduce((count, street) => count + (hand.stages[street]?.length ?? 0), 0);
  const tableKey = `${table.players}/${table.dealer}/${entered}`;
  const [seenTableKey, setSeenTableKey] = useState(tableKey);
  if (seenTableKey !== tableKey) {
    setSeenTableKey(tableKey);
    setSizing(false);
  }
  const turn = disabled ? undefined : turnOf(hand, table);
  const over = !disabled && turn === undefined;
  const preflop = currentStreet(hand, table) === 'preflop';
  const nothingToUndo = disabled || entered === 0 || hand.ended === true;
  return (
    <View style={styles.walk}>
      <Text role="body" style={[styles.prompt, { color: brand('text') }]} aria-live="polite">
        {promptFor(turn, over, sizing && turn ? sizeAsk(turn, preflop) : undefined)}
      </Text>
      <View style={styles.row}>
        {over ? (
          <Button variant="solid" size="lg" onPress={onNewHand} style={styles.button}>
            New hand
          </Button>
        ) : sizing && turn ? (
          sizesOf(turn, preflop).map((size) => (
            <WalkButton
              key={size ?? 'raise'}
              label={sizeLabel(size, preflop, lastRaise(hand, table) !== undefined)}
              onPress={() => {
                setSizing(false);
                onMove({ kind: 'raise', size });
              }}
            />
          ))
        ) : (
          <>
            <WalkButton
              label={ACTION_LABEL.fold}
              disabled={!turn?.owes}
              onPress={() => onMove({ kind: 'fold' })}
            />
            <WalkButton
              label={ACTION_LABEL[turn && !turn.owes ? 'check' : 'call']}
              disabled={!turn}
              onPress={() => onMove({ kind: 'call' })}
            />
            <WalkButton
              label="Call all in"
              disabled={!turn?.owes}
              onPress={() => onMove({ kind: 'call', allIn: true })}
            />
            <WalkButton
              label={ACTION_LABEL[turn?.opens ? 'bet' : 'raise']}
              disabled={!turn?.mayRaise}
              onPress={() => setSizing(true)}
            />
          </>
        )}
      </View>
      <View style={styles.row}>
        {/* Once the walk is over no seat is left to rest, and New hand is the step above. */}
        {!over &&
          (sizing ? (
            <Button variant="ghost" onPress={() => setSizing(false)}>
              Back
            </Button>
          ) : (
            <>
              <Button
                variant="outline"
                size="sm"
                disabled={!turn || turn.seat === HERO}
                onPress={onRestFold}
              >
                {turn && restChecks(hand, table) ? 'Rest check' : 'Rest fold'}
              </Button>
              <NewHandButton disabled={disabled} onPress={onNewHand} />
            </>
          ))}
        <Pressable
          role="button"
          aria-label="Undo the last seat"
          disabled={nothingToUndo}
          onPress={() => {
            setSizing(false);
            onUndo();
          }}
          style={[styles.undo, nothingToUndo && styles.off]}
        >
          <UndoIcon color={brand('text')} />
        </Pressable>
      </View>
    </View>
  );
}

function promptFor(turn: Turn | undefined, over: boolean, sizeAsk: string | undefined): string {
  if (over) return 'The hand is over';
  if (!turn) return 'What did each seat do?';
  const who = turn.seat === HERO ? 'You' : seatName(turn.seat);
  if (sizeAsk) return `${who}: ${sizeAsk}`;
  return turn.seat === HERO ? 'Your turn: what did you do?' : `${who}: what did they do?`;
}

function sizeAsk(turn: Turn, preflop: boolean): string {
  if (preflop) return 'how big a raise?';
  return turn.opens ? 'how big a bet?' : 'all in?';
}

/**
 * The sizes a raise is entered with: the three buckets before the flop and for a street's bet;
 * after the flop a raise over a bet records only whether it is all-in (no size).
 */
function sizesOf(turn: Turn, preflop: boolean): readonly (RaiseSize | undefined)[] {
  return preflop || turn.opens ? RAISE_SIZES : [undefined, 'allIn'];
}

/**
 * A size bucket named by where it ends, the line the rules draw: "≤ 5 blinds", "> 3× theirs" before
 * the flop, "≤ ½ pot" for a bet after it.
 */
function sizeLabel(size: RaiseSize | undefined, preflop: boolean, reraise: boolean): string {
  if (size === 'allIn') return 'All in';
  if (size === undefined) return ACTION_LABEL.raise;
  const line = preflop ? smallRaiseLine(reraise, 'theirs') : SMALL_BET_LINE;
  return `${size === 'small' ? '≤' : '>'} ${line}`;
}

/**
 * The small New hand button, a step beside the others while a hand is under way. Once the walk is
 * over, a big New hand button takes the walk buttons' place instead.
 */
export function NewHandButton({
  disabled,
  onPress,
  style,
}: {
  disabled: boolean;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Button variant="soft" size="sm" disabled={disabled} onPress={onPress} style={style}>
      New hand
    </Button>
  );
}

interface WalkButtonProps {
  readonly label: string;
  readonly disabled?: boolean;
  readonly onPress: () => void;
}

/** One answer to "what did they do?". */
function WalkButton({ label, disabled = false, onPress }: WalkButtonProps) {
  return (
    <Button variant="outline" size="lg" disabled={disabled} onPress={onPress} style={styles.button}>
      {label}
    </Button>
  );
}

const styles = StyleSheet.create({
  walk: { gap: 10 },
  prompt: { fontWeight: '600', textAlign: 'center' },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'space-between' },
  button: {
    flex: 1,
    minHeight: 56,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  undo: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.4 },
});
