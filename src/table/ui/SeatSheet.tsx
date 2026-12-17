import { Button, Dialog } from '@reactive/silk-native';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { seatName } from './seatName';

export interface SeatSheetProps {
  /** The seat tapped; the sheet is closed while there is none. */
  readonly seat: number | undefined;
  readonly dealer: number;
  readonly onDealerHere: (seat: number) => void;
  readonly onClose: () => void;
}

/** What can be set on one seat, in a sheet from the bottom: for now, the dealer button. */
export function SeatSheet({ seat, dealer, onDealerHere, onClose }: SeatSheetProps) {
  // The sheet keeps showing the last seat while it slides away.
  const [shown, setShown] = useState(seat);
  if (seat !== undefined && seat !== shown) setShown(seat);
  return (
    <Dialog.Root
      open={seat !== undefined}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Dialog.Content placement="bottom" style={styles.sheet}>
        {shown !== undefined && (
          <>
            <Dialog.Title>{seatName(shown)}</Dialog.Title>
            <Button
              disabled={shown === dealer}
              onPress={() => {
                onDealerHere(shown);
                onClose();
              }}
            >
              {shown === dealer ? 'Has the dealer button' : 'Dealer button here'}
            </Button>
            <Button variant="ghost" onPress={onClose}>
              Close
            </Button>
          </>
        )}
      </Dialog.Content>
    </Dialog.Root>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: 16 },
});
