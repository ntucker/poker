import { Pressable, Text } from '@reactive/silk-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Ellipse } from 'react-native-svg';

import { useBrand } from '../../theme/useBrand';
import { CHIP_COLORS } from '../../ui/Chip';
import {
  latestActions,
  nextToAct,
  type ActionWord,
  type PlayedTable,
  type ShownAction,
} from '../hand';
import { HERO, seatsOf } from '../table';
import { seatName } from './seatName';
import { OVAL, placed, rimEllipse, seatPoint, type RimPoint } from './oval';

export interface PokerTableProps {
  /** The table and its hand: folded seats fade, and the seat to act is ringed. */
  readonly table: PlayedTable;
  /** Called with the seat tapped; the seats are disabled while there is none. */
  readonly onSeat: ((seat: number) => void) | undefined;
  /** Laid in the middle of the felt: the player's cards. */
  readonly children?: ReactNode;
}

/** The table seen from above: the player at the bottom, each seat a button, and the dealer button. */
export function PokerTable({ table, onSeat, children }: PokerTableProps) {
  const seats = seatsOf(table);
  const acted = latestActions(table.hand, table);
  const next = nextToAct(table.hand, table);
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
          acted={acted.get(seat)}
          next={seat === next}
          at={seatPoint(seat, table.players)}
          onPress={onSeat && (() => onSeat(seat))}
        />
      ))}
      <DealerButton at={seatPoint(table.dealer, table.players)} />
    </View>
  );
}

/** The felt the seats sit round: the rim, and an inner line inside it. */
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
  /** The seat's latest action on this street, or its fold or all-in on an earlier one. */
  readonly acted: ShownAction | undefined;
  /** Whether it is this seat's turn. */
  readonly next: boolean;
  readonly at: RimPoint;
  readonly onPress: (() => void) | undefined;
}

function Seat({ seat, dealer, acted, next, at, onPress }: SeatProps) {
  const brand = useBrand();
  const hero = seat === HERO;
  const kind = acted?.action.kind;
  const [raiseFace, raiseInk] = CHIP_COLORS.raise;
  const [callFace] = CHIP_COLORS.play;
  return (
    <Pressable
      role="button"
      aria-label={[seatName(seat), dealer && 'dealer', acted && actedWords(acted), next && 'to act']
        .filter(Boolean)
        .join(', ')}
      disabled={!onPress}
      onPress={onPress}
      style={[styles.seat, placed(at, 1, OVAL.seat), !onPress && styles.disabled]}
    >
      <View
        style={[
          styles.disc,
          hero
            ? { backgroundColor: brand('accent') }
            : { backgroundColor: brand('felt'), borderColor: brand('line'), borderWidth: 1.5 },
          kind === 'raise' && { backgroundColor: brand(raiseFace), borderColor: brand(raiseFace) },
          kind === 'call' && { borderColor: brand(callFace), borderWidth: 2.5 },
          kind === 'fold' && styles.folded,
          // The ring is in the text colour, so it stands apart from a raiser's chip colour.
          next && {
            borderColor: brand('text'),
            borderWidth: 3,
            boxShadow: `0 0 0 4px ${brand('text', 0.3)}`,
          },
        ]}
      >
        <Text
          style={[
            styles.seatText,
            { color: brand(kind === 'raise' ? raiseInk : hero ? 'onAccent' : 'muted') },
          ]}
        >
          {hero ? 'You' : seat + 1}
        </Text>
      </View>
    </Pressable>
  );
}

const ACTED_WORDS: Record<ActionWord, string> = {
  fold: 'folded',
  check: 'checked',
  call: 'called',
  bet: 'bet',
  raise: 'raised',
};

function actedWords({ action, word }: ShownAction): string {
  return action.size === 'allIn' || action.allIn ? 'all in' : ACTED_WORDS[word];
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
    // Android keeps a dashed edge once set unless every style names one.
    borderStyle: 'solid',
    alignItems: 'center',
    justifyContent: 'center',
  },
  seatText: { fontWeight: '700', fontSize: 13 },
  disabled: { opacity: 0.35 },
  folded: { borderStyle: 'dashed', opacity: 0.45 },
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
