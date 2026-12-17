import { Button, Dialog } from '@reactive/silk-native';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import type { SeatTraits, TableTraits } from '../../opponents/traits';
import { TraitPicker } from '../../opponents/ui/TraitPicker';
import { BLUFFS_BIG_WORDS, RAISES_WORDS } from '../../opponents/ui/traitWords';
import { HERO } from '../table';
import { seatName } from './seatName';

export interface SeatSheetProps {
  /** The seat tapped; the sheet is closed while there is none. */
  readonly seat: number | undefined;
  readonly dealer: number;
  /** How the player judges each seat. */
  readonly traits: TableTraits;
  readonly onDealerHere: (seat: number) => void;
  readonly onTraits: (seat: number, traits: SeatTraits) => void;
  readonly onClose: () => void;
}

/**
 * What can be set on one seat, in a sheet from the bottom: the dealer button, and for another
 * player, how they play. Traits stay from hand to hand.
 */
export function SeatSheet({
  seat,
  dealer,
  traits,
  onDealerHere,
  onTraits,
  onClose,
}: SeatSheetProps) {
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
            {shown !== HERO && (
              <>
                <TraitPicker
                  words={RAISES_WORDS}
                  value={traits[shown]?.raises}
                  onChange={(raises) => onTraits(shown, { raises })}
                />
                <TraitPicker
                  words={BLUFFS_BIG_WORDS}
                  value={traits[shown]?.bluffsBig}
                  onChange={(bluffsBig) => onTraits(shown, { bluffsBig })}
                />
              </>
            )}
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
