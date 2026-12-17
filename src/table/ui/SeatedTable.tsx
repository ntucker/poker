import { useController } from '@data-client/react';
import { useState, type ReactNode } from 'react';

import { moveDealer } from '../../resources/TableSession';
import { PokerTable } from './PokerTable';
import { SeatSheet } from './SeatSheet';
import { useTable } from './useTable';

/** The player's saved table, where a tap on a seat opens what can be set on it. */
export function SeatedTable({ children }: { children?: ReactNode }) {
  const ctrl = useController();
  const table = useTable();
  const [tapped, setTapped] = useState<number>();
  return (
    <>
      <PokerTable table={table} onSeat={setTapped}>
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
