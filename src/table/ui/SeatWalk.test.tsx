import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { Pressable, Text } from 'react-native';

import { NO_TRAITS } from '../../opponents/traits';
import { fitToPlayers } from '../../resources/TableSession';
import { act as enter, NEW_HAND, undo, type Move, type PlayedTable } from '../hand';
import { nextHand } from '../table';
import { play } from '../../testing/play';
import { SeatWalk } from './SeatWalk';

const FOLD: Move = { kind: 'fold' };
const CALL: Move = { kind: 'call' };
const ALL_IN: Move = { kind: 'raise', size: 'allIn' };

/** A heads-up table, button on the player, after `moves`. */
const play2 = (...moves: Move[]): PlayedTable => {
  const table = { players: 2 as const, dealer: 0 };
  return { ...table, hand: play(table, ...moves) };
};

/** The walk over a table whose changes make a new table, as the saved session does. */
function Walk({ start, onNewHand = jest.fn() }: { start: PlayedTable; onNewHand?: () => void }) {
  const [table, setTable] = useState(start);
  return (
    <>
      <Pressable onPress={() => setTable({ ...nextHand(table), hand: NEW_HAND })}>
        <Text>Next hand</Text>
      </Pressable>
      <Pressable
        onPress={() =>
          setTable(
            fitToPlayers(
              { ...table, traits: NO_TRAITS, handId: 'h:0', revision: 0, version: 1 },
              6,
            ),
          )
        }
      >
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
        onNewHand={onNewHand}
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
    await fireEvent.press(screen.getByText('Next hand'));
    expect(screen.queryByText('All in')).toBeNull();
    await fireEvent.press(screen.getByText('Next hand')); // the button is back on seat 0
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

describe('the seat walk after the flop', () => {
  it('words the moves by what is owed, and sizes a bet against the pot', async () => {
    // Heads-up, both limp: the big blind opens the flop with nothing owed.
    await render(<Walk start={play2(CALL, CALL)} />);
    expect(screen.getByText('Check')).toBeTruthy();
    expect(screen.getByText('Bet')).toBeTruthy();
    expect(screen.getByText('Rest check')).toBeTruthy();
    await fireEvent.press(screen.getByText('Bet'));
    expect(screen.getByText('Seat 2: how big a bet?')).toBeTruthy();
    await fireEvent.press(screen.getByText('≤ ½ pot'));
    // Facing the bet: Call, Call all in, and a raise that asks only whether it is all-in.
    expect(screen.getByText('Call')).toBeTruthy();
    await fireEvent.press(screen.getByText('Raise'));
    expect(screen.getByText('You: all in?')).toBeTruthy();
    expect(screen.getByText('All in')).toBeTruthy();
    expect(screen.queryByText('≤ ½ pot')).toBeNull();
  });

  it('ends in New hand once the walk is over', async () => {
    const onNewHand = jest.fn();
    await render(<Walk start={play2(CALL, CALL, ALL_IN, CALL)} onNewHand={onNewHand} />);
    expect(screen.getByText('The hand is over')).toBeTruthy();
    await fireEvent.press(screen.getByText('New hand'));
    expect(onNewHand).toHaveBeenCalled();
    expect(screen.queryByText('Rest fold')).toBeNull(); // the walk's New hand replaces the small one
  });
});
