import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { Pressable, Text } from 'react-native';

import { fitToPlayers } from '../../resources/TableSession';
import { act as enter, NEW_HAND, undo, type Move, type PlayedTable } from '../../table/hand';
import { nextHand } from '../../table/table';
import { SeatWalk } from './SeatWalk';

// Silk's index loads Reanimated, which has no native module under Jest; plain views stand in.
jest.mock('@reactive/silk-native', () => {
  const { Pressable, Text } = jest.requireActual<typeof import('react-native')>('react-native');
  const Button = ({ children, ...rest }: { children?: React.ReactNode }) => (
    <Pressable {...rest}>
      <Text>{children}</Text>
    </Pressable>
  );
  return { Button, Pressable, Text };
});

const FOLD: Move = { kind: 'fold' };

/** The walk over a table whose changes make a new table, as the saved session does. */
function Walk({ start }: { start: PlayedTable }) {
  const [table, setTable] = useState(start);
  return (
    <>
      <Pressable onPress={() => setTable({ ...nextHand(table), hand: NEW_HAND })}>
        <Text>New hand</Text>
      </Pressable>
      <Pressable onPress={() => setTable(fitToPlayers(table, 6))}>
        <Text>6 players</Text>
      </Pressable>
      <Pressable onPress={() => setTable({ ...table, hand: enter(table.hand, table, FOLD) })}>
        <Text>Fold from elsewhere</Text>
      </Pressable>
      <SeatWalk
        table={table}
        disabled={false}
        onMove={(move: Move) => setTable({ ...table, hand: enter(table.hand, table, move) })}
        onRestFold={jest.fn()}
        onUndo={() => setTable({ ...table, hand: undo(table.hand) })}
      />
    </>
  );
}

describe('the seat walk', () => {
  it('asks a raise’s size only on the turn Raise was tapped', async () => {
    await render(<Walk start={{ players: 9, dealer: 0, hand: NEW_HAND }} />);
    const sizeShown = () => screen.queryByText('All in') !== null;
    await fireEvent.press(screen.getByText('Call')); // seat 4
    await fireEvent.press(screen.getByText('Raise')); // seat 5
    expect(sizeShown()).toBe(true);
    await fireEvent.press(screen.getByLabelText('Undo the last seat'));
    expect(sizeShown()).toBe(false);
    await fireEvent.press(screen.getByText('Call')); // seat 4 again: the same count of actions
    expect(sizeShown()).toBe(false);
    expect(screen.getByText('Seat 5: what did they do?')).toBeTruthy();
  });

  it('closes the size step on a new hand, and keeps it closed when the button comes back', async () => {
    await render(<Walk start={{ players: 2, dealer: 0, hand: NEW_HAND }} />);
    await fireEvent.press(screen.getByText('Raise'));
    expect(screen.queryByText('All in')).not.toBeNull();
    await fireEvent.press(screen.getByText('New hand'));
    expect(screen.queryByText('All in')).toBeNull();
    await fireEvent.press(screen.getByText('New hand')); // the button is back on seat 0
    expect(screen.queryByText('All in')).toBeNull();
  });

  it('closes the size step when the player count changes', async () => {
    await render(<Walk start={{ players: 9, dealer: 0, hand: NEW_HAND }} />);
    await fireEvent.press(screen.getByText('Raise'));
    await fireEvent.press(screen.getByText('6 players'));
    expect(screen.queryByText('All in')).toBeNull();
  });

  it('closes the size step when the hand changes from elsewhere', async () => {
    await render(<Walk start={{ players: 9, dealer: 0, hand: NEW_HAND }} />);
    await fireEvent.press(screen.getByText('Raise'));
    await fireEvent.press(screen.getByText('Fold from elsewhere'));
    expect(screen.queryByText('All in')).toBeNull();
  });
});
