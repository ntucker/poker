import { Pressable, Text } from '@reactive/silk-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Ellipse } from 'react-native-svg';

import { useBrand } from '../../theme/useBrand';
import { HERO, type Table } from '../table';
import { seatName } from './seatName';
import { OVAL, placed, rimEllipse, seatPoint, type RimPoint } from './oval';

export interface PokerTableProps {
  readonly table: Table;
  /** Called with the seat tapped; the seats are disabled while there is none. */
  readonly onSeat: ((seat: number) => void) | undefined;
  /** Laid in the middle of the felt: the player's cards. */
  readonly children?: ReactNode;
}

/** The table seen from above: the player at the bottom, each seat a button, and the dealer button. */
export function PokerTable({ table, onSeat, children }: PokerTableProps) {
  const seats = Array.from({ length: table.players }, (_, seat) => seat);
  return (
    <View style={styles.area}>
      <Rim />
      <View pointerEvents="box-none" style={styles.middle}>
        {children}
      </View>
      {seats.map((seat) => (
        <Seat
          key={seat}
          seat={seat}
          dealer={seat === table.dealer}
          at={seatPoint(seat, table.players)}
          onPress={onSeat && (() => onSeat(seat))}
        />
      ))}
      <DealerButton at={seatPoint(table.dealer, table.players)} />
    </View>
  );
}

/** The felt the seats sit round: the rim, and an inset line inside it. */
function Rim() {
  const brand = useBrand();
  return (
    <Svg width="100%" height={OVAL.height} style={StyleSheet.absoluteFill} aria-hidden>
      <Ellipse
        {...rimEllipse(1)}
        fill={brand('felt')}
        stroke={brand('glow')}
        strokeWidth={RIM_STROKE}
      />
      <Ellipse {...rimEllipse(INNER_LINE)} fill="none" stroke={brand('line')} strokeWidth={1} />
    </Svg>
  );
}

interface SeatProps {
  readonly seat: number;
  readonly dealer: boolean;
  readonly at: RimPoint;
  readonly onPress: (() => void) | undefined;
}

function Seat({ seat, dealer, at, onPress }: SeatProps) {
  const brand = useBrand();
  const hero = seat === HERO;
  return (
    <Pressable
      role="button"
      aria-label={`${seatName(seat)}${dealer ? ', dealer' : ''}`}
      disabled={!onPress}
      onPress={onPress}
      style={[styles.seat, placed(at, 1, OVAL.seat), !onPress && styles.waiting]}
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
/** The rim's width in points. */
const RIM_STROKE = 6;
/** The inner line's size, as a share of the rim's. */
const INNER_LINE = 0.93;
const DISC = 38;

const styles = StyleSheet.create({
  area: { height: OVAL.height },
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
  // Seats wait for the saved table: shown disabled, as RankPad shows its keys.
  waiting: { opacity: 0.35 },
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
