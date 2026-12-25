import { Heading, Pressable, Text } from '@reactive/silk-native';
import { Link, useGlobalSearchParams, usePathname, type Href } from 'expo-router';
import { useEffect, type ComponentType, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Mark } from '../brand/Mark';
import { useBrand } from '../theme/useBrand';
import { useHydrated } from '../theme/useHydrated';
import { useScheme } from '../theme/useScheme';
import { Backdrop } from './Backdrop';
import { HandsIcon, OutsIcon, PreflopIcon } from './icons';

/** The app's tools, by the name on each one's tab. */
export type Area = 'Hands' | 'Table' | 'Outs';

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

/** The three tools, each a link, the one showing in the accent. */
function BottomNav({ area }: { area: Area }) {
  const brand = useBrand();
  const tableHref = useTablePage(area);
  return (
    <View
      role="tablist"
      aria-label="Tools"
      style={[styles.nav, { borderTopColor: brand('line'), backgroundColor: brand('felt') }]}
    >
      <Tab label="Hands" href="/" Icon={HandsIcon} current={area === 'Hands'} />
      <Tab label="Table" href={tableHref} Icon={PreflopIcon} current={area === 'Table'} />
      <Tab label="Outs" href="/outs" Icon={OutsIcon} current={area === 'Outs'} />
    </View>
  );
}

/**
 * The Table page as the player left it. Its params hold the cards picked there, so the Table tab
 * goes back to them; the table itself drops whatever no longer fits the saved hand, such as cards
 * from before a player count change. It lives outside React because each tool's layout, nav
 * included, unmounts when its tab is left; it lasts as long as the app runs, as page params do.
 */
let tablePage: Href = '/table';

/**
 * Where the Table tab goes: this page while it is the table, else the table as it was left. The
 * route read is the one showing, and the Table layout can stay mounted under another page (a link
 * opened while the app runs pushes it), so the page is the table only when the route says so.
 */
function useTablePage(area: Area): Href {
  const pathname = usePathname();
  const params = useGlobalSearchParams();
  const hydrated = useHydrated();
  const page: Href | undefined =
    area === 'Table' && hydrated && pathname === '/table' ? { pathname, params } : undefined;
  useEffect(() => {
    if (page) tablePage = page;
  });
  return page ?? tablePage;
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
  navItem: { flex: 1, height: 64, alignItems: 'center', justifyContent: 'center', gap: 4 },
  navLabel: { fontWeight: '600', fontSize: 12 },
});
