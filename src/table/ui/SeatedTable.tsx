import { useController } from '@data-client/react';
import { useState, type ReactNode } from 'react';

import { moveDealer } from '../../resources/TableSession';
import { PokerTable } from './PokerTable';
import { SeatSheet } from './SeatSheet';
import type { TableState } from './useTable';

export interface SeatedTableProps extends TableState {
  /** Laid in the middle of the felt: the player's cards. */
  readonly children?: ReactNode;
}

/** The table, where a tap on a seat opens what can be set on it; seats wait for the saved table. */
export function SeatedTable({ table, hand, ready, children }: SeatedTableProps) {
  const ctrl = useController();
  const [tapped, setTapped] = useState<number>();
  return (
    <>
      <PokerTable table={table} hand={hand} onSeat={ready ? setTapped : undefined}>
        {children}
      </PokerTable>
      <SeatSheet
        seat={tapped}
        dealer={table.dealer}
        onDealerHere={(seat) => ctrl.fetch(moveDealer, { seat })}
        onClose={() => setTapped(undefined)}
      />
    </>
  );
}
