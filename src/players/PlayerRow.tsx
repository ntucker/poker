import { useController, useDLE } from '@data-client/react';
import { Pressable, Text, Tooltip } from '@reactive/silk-native';
import { StyleSheet, View } from 'react-native';

import { getSettings, setPlayers } from '../resources/Settings';
import { useBrand } from '../theme/useBrand';
import { Chip } from '../ui/Chip';
import { PlayersIcon } from '../ui/icons';
import { DEFAULT_PLAYERS, PLAYER_COUNTS } from './players';

const SIZE = 36;

/**
 * Players dealt in, one tap to set: a row of 2 to 9 with the chosen count
 * drawn as a chip. Every tool shares it, and it is saved on the device.
 */
export function PlayerRow() {
  const brand = useBrand();
  const ctrl = useController();
  const { data } = useDLE(getSettings);
  const players = data?.players ?? DEFAULT_PLAYERS;
  return (
    <View role="radiogroup" aria-label="Players dealt in" style={styles.row}>
      <Tooltip.Root>
        <Tooltip.Trigger style={styles.icon}>
          <PlayersIcon color={brand('muted')} />
        </Tooltip.Trigger>
        <Tooltip.Content side="bottom" align="start">
          Players dealt in. The fewer there are, the more hands are worth playing.
        </Tooltip.Content>
      </Tooltip.Root>
      {PLAYER_COUNTS.map((n) => {
        const chosen = n === players;
        return (
          <Pressable
            key={n}
            role="radio"
            aria-checked={chosen}
            aria-label={`${n} players`}
            onPress={() => ctrl.fetch(setPlayers, { players: n })}
            style={styles.hit}
          >
            {chosen ? (
              <Chip color="accent" size={SIZE} label={n} />
            ) : (
              <View style={[styles.number, { borderColor: brand('line') }]}>
                <Text style={[styles.digit, { color: brand('text') }]}>{n}</Text>
              </View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  icon: { padding: 2 },
  // Slots shrink to fit a 360-wide phone; the circles keep their size.
  hit: {
    flexShrink: 1,
    width: SIZE + 4,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
  },
  number: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  digit: { fontWeight: '700', fontSize: 15 },
});
