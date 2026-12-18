import { Button, Pressable, Text } from '@reactive/silk-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ACTION_LABEL } from '../../decision/ui/actionLabel';
import type { Move, PlayedTable } from '../../table/hand';
import { canCheck, lastRaise, nextToAct } from '../../table/preflopRound';
import { RAISE_SIZES, type RaiseSize } from '../../table/size';
import { HERO } from '../../table/table';
import { seatName } from '../../table/ui/seatName';
import { useBrand } from '../../theme/useBrand';
import { UndoIcon } from '../../ui/icons';
import { smallRaiseLine } from './wording';

export interface SeatWalkProps {
  readonly table: PlayedTable;
  /** Nothing can be entered yet: the saved table hasn't been read. */
  readonly disabled: boolean;
  readonly onMove: (move: Move) => void;
  readonly onRestFold: () => void;
  readonly onUndo: () => void;
}

/**
 * The hand entered seat by seat, in betting order: what the seat to act did, a raise's size in
 * the buckets the rules compare, every seat before the player folding at once, and undo.
 */
export function SeatWalk({ table, disabled, onMove, onRestFold, onUndo }: SeatWalkProps) {
  const brand = useBrand();
  const { hand } = table;
  const actions = hand.stages.preflop;
  // The size step closes when a size is picked, on Back and on undo (Rest fold is hidden while it
  // is open), and as soon as the table changes from elsewhere: a new hand or a moved dealer
  // button, another player count, or a seat entered or taken back.
  const [sizing, setSizing] = useState(false);
  const tableKey = `${table.players}/${table.dealer}/${actions.length}`;
  const [seenTableKey, setSeenTableKey] = useState(tableKey);
  if (seenTableKey !== tableKey) {
    setSeenTableKey(tableKey);
    setSizing(false);
  }
  const next = disabled ? undefined : nextToAct(hand, table);
  const over = !disabled && next === undefined;
  const reraise = lastRaise(hand) !== undefined;
  const nothingToUndo = disabled || actions.length === 0;
  return (
    <View style={styles.walk}>
      <Text role="body" style={[styles.prompt, { color: brand('text') }]} aria-live="polite">
        {promptFor(next, over, sizing)}
      </Text>
      <View style={styles.row}>
        {sizing
          ? RAISE_SIZES.map((size) => (
              <WalkButton
                key={size}
                label={sizeLabel(size, reraise)}
                onPress={() => {
                  setSizing(false);
                  onMove({ kind: 'raise', size });
                }}
              />
            ))
          : WALK_MOVES.map((move) => (
              <WalkButton
                key={move}
                label={ACTION_LABEL[move === 'call' && canCheck(hand, table) ? 'check' : move]}
                disabled={next === undefined}
                onPress={() => (move === 'raise' ? setSizing(true) : onMove({ kind: move }))}
              />
            ))}
      </View>
      <View style={styles.row}>
        {sizing ? (
          <Button variant="ghost" onPress={() => setSizing(false)}>
            Back
          </Button>
        ) : (
          <Button
            variant="outline"
            size="sm"
            disabled={next === undefined || next === HERO}
            onPress={onRestFold}
          >
            Rest fold
          </Button>
        )}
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

/** The three answers to "what did they do?"; a raise then asks its size. */
const WALK_MOVES = ['fold', 'call', 'raise'] as const;

function promptFor(next: number | undefined, over: boolean, sizing: boolean): string {
  if (over) return 'Betting before the flop is over';
  if (next === undefined) return 'What did each seat do?';
  const who = next === HERO ? 'You' : seatName(next);
  if (sizing) return `${who}: how big a raise?`;
  return next === HERO ? 'Your turn: what did you do?' : `${who}: what did they do?`;
}

/** A size bucket named by where it ends, the line the rules draw: "≤ 5 blinds", "> 3× theirs". */
function sizeLabel(size: RaiseSize, reraise: boolean): string {
  if (size === 'allIn') return 'All in';
  return `${size === 'small' ? '≤' : '>'} ${smallRaiseLine(reraise, 'theirs')}`;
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
