import { Button, Dialog } from '@reactive/silk-native';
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
  return (
    <Dialog.Root
      open={seat !== undefined}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Dialog.Content placement="bottom" style={styles.sheet}>
        {seat !== undefined && (
          <>
            <Dialog.Title>{seatName(seat)}</Dialog.Title>
            <Button
              disabled={seat === dealer}
              onPress={() => {
                onDealerHere(seat);
                onClose();
              }}
            >
              {seat === dealer ? 'Has the dealer button' : 'Dealer button here'}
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
