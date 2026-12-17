import { Heading, Pressable, Text } from '@reactive/silk-native';
import { Link, type Href } from 'expo-router';
import type { ComponentType, ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Mark } from '../brand/Mark';
import { useBrand } from '../theme/useBrand';
import { useScheme } from '../theme/useScheme';
import { Backdrop } from './Backdrop';
import { ComingSoon } from './ComingSoon';
import { HandsIcon, OutsIcon, PreflopIcon } from './icons';

/** The app's tools, by the name on each one's tab. */
export type Area = 'Hands' | 'Outs';

/** The widest the app column grows on a desktop screen. */
const COLUMN = 480;

/** The app's frame: the logo on top, the screen's content, and the tools along the bottom. */
export function AppChrome({ area, children }: { area: Area; children: ReactNode }) {
  const scheme = useScheme();
  const brand = useBrand();
  return (
    <Backdrop>
      <SafeAreaView style={styles.safe}>
        <View style={styles.column}>
          <View style={styles.header}>
            <Mark variant="icon" scheme={scheme} height={22} />
            <Heading level="1" size="sm" style={styles.wordmark}>
              outs
            </Heading>
            <Text role="caption" style={[styles.area, { color: brand('muted') }]}>
              {area}
            </Text>
          </View>
          <ScrollView contentContainerStyle={styles.content}>{children}</ScrollView>
          <BottomNav area={area} />
        </View>
      </SafeAreaView>
    </Backdrop>
  );
}

/** The three tools; the table isn't built yet, so it shows what is coming. */
function BottomNav({ area }: { area: Area }) {
  const brand = useBrand();
  return (
    <View
      role="tablist"
      aria-label="Tools"
      style={[styles.nav, { borderTopColor: brand('line'), backgroundColor: brand('felt') }]}
    >
      <Tab label="Hands" href="/" Icon={HandsIcon} current={area === 'Hands'} />
      <SoonTab
        label="Table"
        feature="the table advisor"
        icon={<PreflopIcon color={brand('muted')} />}
      />
      <Tab label="Outs" href="/outs" Icon={OutsIcon} current={area === 'Outs'} />
    </View>
  );
}

interface TabProps {
  readonly label: string;
  readonly href: Href;
  readonly Icon: ComponentType<{ color: string }>;
  readonly current: boolean;
}

/** A tool's tab: a link to it, in the accent while it is the one showing. */
function Tab({ label, href, Icon, current }: TabProps) {
  const brand = useBrand();
  const color = brand(current ? 'accent' : 'muted');
  return (
    <Link href={href} replace asChild>
      <Pressable role="tab" aria-selected={current} style={styles.navItem}>
        <Icon color={color} />
        <Text role="caption" style={[styles.navLabel, { color }]}>
          {label}
        </Text>
      </Pressable>
    </Link>
  );
}

function SoonTab({ label, feature, icon }: { label: string; feature: string; icon: ReactNode }) {
  const brand = useBrand();
  return (
    <ComingSoon
      label={label}
      feature={feature}
      role="tab"
      style={styles.navItemBox}
      pressStyle={styles.navItem}
    >
      <View style={styles.soon}>
        {icon}
        <Text role="caption" style={[styles.navLabel, { color: brand('muted') }]}>
          {label}
        </Text>
      </View>
    </ComingSoon>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  column: { flex: 1, width: '100%', maxWidth: COLUMN, alignSelf: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 20,
    paddingTop: 20,
  },
  area: { marginLeft: 'auto', fontWeight: '600', letterSpacing: 1.7, textTransform: 'uppercase' },
  wordmark: { fontSize: 22, lineHeight: 26, fontWeight: '800' },
  content: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 20, gap: 12 },
  nav: { flexDirection: 'row', borderTopWidth: 1 },
  navItemBox: { flex: 1 },
  navItem: { flex: 1, height: 64, alignItems: 'center', justifyContent: 'center', gap: 4 },
  soon: { alignItems: 'center', gap: 4, opacity: 0.55 },
  navLabel: { fontWeight: '600', fontSize: 12 },
});
