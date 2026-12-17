import { Button, Pressable, Text } from '@reactive/silk-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { canCheck, nextToAct, type HandState, type Move } from '../../table/hand';
import { RAISE_SIZES, type RaiseSize } from '../../table/size';
import { HERO, type Table } from '../../table/table';
import { seatName } from '../../table/ui/seatName';
import { useBrand } from '../../theme/useBrand';
import { UndoIcon } from '../../ui/icons';
import { SMALL_RAISE_MAX_BLINDS, SMALL_RERAISE_MAX_TIMES } from '../policy';

export interface SeatWalkProps {
  readonly table: Table;
  readonly hand: HandState;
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
export function SeatWalk({ table, hand, disabled, onMove, onRestFold, onUndo }: SeatWalkProps) {
  const brand = useBrand();
  // Asking a raise's size belongs to the turn it was asked on: any change to the hand (a seat
  // entered, undo, a new hand) ends it.
  const [sizingFor, setSizingFor] = useState<HandState>();
  const sizing = sizingFor === hand;
  const next = disabled ? undefined : nextToAct(hand, table);
  const over = !disabled && next === undefined;
  const nothingToUndo = disabled || hand.stages.preflop.length === 0;
  const reraise = hand.stages.preflop.some((action) => action.kind === 'raise');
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
                label={SIZE_LABEL[size]}
                note={sizeNote(size, reraise)}
                onPress={() => onMove({ kind: 'raise', size })}
              />
            ))
          : [
              <WalkButton
                key="fold"
                label="Fold"
                disabled={next === undefined}
                onPress={() => onMove({ kind: 'fold' })}
              />,
              <WalkButton
                key="call"
                label={next !== undefined && canCheck(hand, table) ? 'Check' : 'Call'}
                disabled={next === undefined}
                onPress={() => onMove({ kind: 'call' })}
              />,
              <WalkButton
                key="raise"
                label="Raise"
                disabled={next === undefined}
                onPress={() => setSizingFor(hand)}
              />,
            ]}
      </View>
      <View style={styles.row}>
        {sizing ? (
          <Button variant="ghost" onPress={() => setSizingFor(undefined)}>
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
          onPress={onUndo}
          style={[styles.undo, nothingToUndo && styles.off]}
        >
          <UndoIcon color={brand('text')} />
        </Pressable>
      </View>
    </View>
  );
}

function promptFor(next: number | undefined, over: boolean, sizing: boolean): string {
  if (over) return 'Betting before the flop is over';
  if (next === undefined) return 'What did each seat do?';
  const who = next === HERO ? 'You' : seatName(next);
  if (sizing) return `${who}: how big a raise?`;
  return next === HERO ? 'Your turn: what did you do?' : `${who}: what did they do?`;
}

const SIZE_LABEL: Record<RaiseSize, string> = { small: 'Small', big: 'Big', allIn: 'All in' };

/** Where small ends, in the unit the rules draw it: blinds for a first raise, times theirs after. */
function sizeNote(size: RaiseSize, reraise: boolean): string | undefined {
  const line = reraise ? `${SMALL_RERAISE_MAX_TIMES}× theirs` : `${SMALL_RAISE_MAX_BLINDS} blinds`;
  if (size === 'small') return `up to ${line}`;
  if (size === 'big') return `over ${line}`;
  return undefined;
}

interface WalkButtonProps {
  readonly label: string;
  readonly note?: string;
  readonly disabled?: boolean;
  readonly onPress: () => void;
}

function WalkButton({ label, note, disabled = false, onPress }: WalkButtonProps) {
  const brand = useBrand();
  return (
    <Pressable
      role="button"
      disabled={disabled}
      onPress={onPress}
      style={[styles.button, { borderColor: brand('line') }, disabled && styles.off]}
    >
      <Text style={[styles.label, { color: brand('text') }]}>{label}</Text>
      {note ? (
        <Text role="caption" style={{ color: brand('muted') }}>
          {note}
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  walk: { gap: 10 },
  prompt: { fontWeight: '600', textAlign: 'center' },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'space-between' },
  button: {
    flex: 1,
    minHeight: 56,
    paddingVertical: 6,
    paddingHorizontal: 4,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontSize: 15, fontWeight: '700' },
  undo: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.4 },
});
