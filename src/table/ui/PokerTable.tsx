import { Pressable, Text } from '@reactive/silk-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useBrand } from '../../theme/useBrand';
import { HERO, type Table } from '../table';
import { seatName } from './seatName';
import { OVAL, placed, seatPoint, type RimPoint } from './oval';

export interface PokerTableProps {
  readonly table: Table;
  readonly onSeat: (seat: number) => void;
  /** Laid in the middle of the felt: the player's cards. */
  readonly children?: ReactNode;
}

/** The table seen from above: the player at the bottom, each seat a button, and the dealer button. */
export function PokerTable({ table, onSeat, children }: PokerTableProps) {
  const brand = useBrand();
  const seats = Array.from({ length: table.players }, (_, seat) => seat);
  return (
    <View style={styles.area}>
      <View style={[styles.oval, { backgroundColor: brand('felt'), borderColor: brand('glow') }]}>
        <View pointerEvents="none" style={[styles.inset, { borderColor: brand('line') }]} />
      </View>
      <View pointerEvents="box-none" style={styles.middle}>
        {children}
      </View>
      {seats.map((seat) => (
        <Seat
          key={seat}
          seat={seat}
          dealer={seat === table.dealer}
          at={seatPoint(seat, table.players)}
          onPress={() => onSeat(seat)}
        />
      ))}
      <DealerButton at={seatPoint(table.dealer, table.players)} />
    </View>
  );
}

interface SeatProps {
  readonly seat: number;
  readonly dealer: boolean;
  readonly at: RimPoint;
  readonly onPress: () => void;
}

function Seat({ seat, dealer, at, onPress }: SeatProps) {
  const brand = useBrand();
  const hero = seat === HERO;
  return (
    <Pressable
      role="button"
      aria-label={`${seatName(seat)}${dealer ? ', dealer' : ''}`}
      onPress={onPress}
      style={[styles.seat, placed(at, 1, OVAL.seat)]}
    >
      <View
        style={[
          styles.disc,
          hero
            ? { backgroundColor: brand('accent') }
            : { backgroundColor: brand('felt'), borderColor: brand('line'), borderWidth: 1.5 },
        ]}
      >
        <Text style={[styles.seatText, { color: brand(hero ? 'onAccent' : 'muted') }]}>
          {hero ? 'You' : seat + 1}
        </Text>
      </View>
    </Pressable>
  );
}

/** The dealer button, on the felt in front of the dealer's seat. Its seat's label names it. */
function DealerButton({ at }: { at: RimPoint }) {
  const brand = useBrand();
  return (
    <View
      aria-hidden
      pointerEvents="none"
      style={[
        styles.button,
        placed(at, OVAL.button, BUTTON),
        { backgroundColor: brand('cardFace'), boxShadow: `0 2px 4px ${brand('shadow', 0.4)}` },
      ]}
    >
      <Text style={[styles.buttonText, { color: brand('spades') }]}>D</Text>
    </View>
  );
}

const BUTTON = 22;
const DISC = 38;

const styles = StyleSheet.create({
  area: { height: OVAL.height },
  oval: {
    position: 'absolute',
    left: `${(0.5 - OVAL.across) * 100}%`,
    right: `${(0.5 - OVAL.across) * 100}%`,
    top: OVAL.height / 2 - OVAL.down,
    bottom: OVAL.height / 2 - OVAL.down,
    borderRadius: 9999,
    borderWidth: 5,
  },
  inset: { position: 'absolute', inset: 6, borderRadius: 9999, borderWidth: 1 },
  middle: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  seat: {
    position: 'absolute',
    width: OVAL.seat,
    height: OVAL.seat,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: OVAL.seat,
  },
  disc: {
    width: DISC,
    height: DISC,
    borderRadius: DISC,
    alignItems: 'center',
    justifyContent: 'center',
  },
  seatText: { fontWeight: '700', fontSize: 13 },
  button: {
    position: 'absolute',
    width: BUTTON,
    height: BUTTON,
    borderRadius: BUTTON,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontWeight: '700', fontSize: 11 },
});
