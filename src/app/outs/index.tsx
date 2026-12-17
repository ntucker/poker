import { Pressable, Text } from '@reactive/silk-native';
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AnswerPanel } from '../../decision/ui/AnswerPanel';
import { useSearchParam } from '../../navigation/useSearchParam';
import { decideDraw } from '../../outs/decide';
import {
  DRAWS,
  allInShown,
  drawOf,
  oneShortMultiple,
  shownMultiple,
  type Draw,
  type DrawId,
} from '../../outs/draws';
import { quickWording } from '../../outs/ui/quickWording';
import { useBrand } from '../../theme/useBrand';

/** Each draw as the player names it. */
const DRAW_NAME: Record<DrawId, string> = {
  'inside-straight': 'Inside straight',
  'two-overcards': 'Two high cards',
  'open-ended': 'Open-ended straight',
  flush: 'Four to a flush',
  'flush-inside': 'Flush + inside straight',
  'flush-open-ended': 'Flush + open-ended',
};

/** Quick pick: name the draw, and see the pot it takes to call, counted in calls. */
export default function QuickPick() {
  const brand = useBrand();
  const router = useRouter();
  const draw = drawOf(useSearchParam('draw'));
  return (
    <>
      <Text role="caption" style={[styles.section, { color: brand('muted') }]}>
        What are you one card short of?
      </Text>
      <View role="radiogroup" aria-label="Draw" style={styles.grid}>
        {DRAWS.map((option) => (
          <DrawKey
            key={option.id}
            draw={option}
            picked={option.id === draw?.id}
            onPress={() => router.setParams({ draw: option.id })}
          />
        ))}
      </View>
      {draw && <DrawAnswer draw={draw} />}
    </>
  );
}

function DrawKey({ draw, picked, onPress }: { draw: Draw; picked: boolean; onPress: () => void }) {
  const brand = useBrand();
  const ink = brand(picked ? 'onAccent' : 'text');
  return (
    <Pressable
      role="radio"
      aria-checked={picked}
      onPress={onPress}
      style={[
        styles.key,
        { borderColor: picked ? brand('accent') : brand('line') },
        picked && { backgroundColor: brand('accent') },
      ]}
    >
      <Text style={[styles.keyName, { color: ink }]}>{DRAW_NAME[draw.id]}</Text>
      <Text style={[styles.keyMultiple, { color: ink }]}>{shownMultiple(draw.outs)}×</Text>
    </Pressable>
  );
}

/** The answer, and the two prices that change it: one more bet to win, and an all-in. */
function DrawAnswer({ draw }: { draw: Draw }) {
  const brand = useBrand();
  const allIn = allInShown(draw.outs);
  return (
    <AnswerPanel decision={decideDraw(draw.outs)} wording={quickWording}>
      <Text role="body" style={{ color: brand('text') }}>
        <Text style={styles.strong}>Only {oneShortMultiple(draw.outs)}×?</Text> Call if you would
        win one more bet that size after you hit.
      </Text>
      <Text role="body" style={{ color: brand('text') }}>
        <Text style={styles.strong}>All-in on the flop?</Text> {allInWords(allIn)}
      </Text>
    </AnswerPanel>
  );
}

/** Whole multiples are rounded, so they read as estimates; tenths are rounded up, so they don't. */
function allInWords(allIn: number | 'any'): string {
  if (allIn === 'any') return 'Call at any price.';
  return Number.isInteger(allIn) ? `About ${allIn}× is enough.` : `${allIn}× is enough.`;
}

const styles = StyleSheet.create({
  section: { fontWeight: '600', letterSpacing: 1, textTransform: 'uppercase' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  key: {
    flexBasis: '45%',
    flexGrow: 1,
    minHeight: 58,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  keyName: { flexShrink: 1, fontSize: 14, fontWeight: '600' },
  keyMultiple: { fontSize: 22, fontWeight: '700' },
  strong: { fontWeight: '700' },
});
