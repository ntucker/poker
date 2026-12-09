import { Heading, Stack, Text } from '@reactive/silk-native';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Mark } from '../brand/Mark';
import { useScheme } from '../theme/useScheme';

export default function Home() {
  const scheme = useScheme();
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.center}>
        <Stack gap="6" align="center">
          <Stack gap="4" align="center">
            <Mark variant="logo" scheme={scheme} height={80} />
            <Heading level="1" size="xl">
              outs
            </Heading>
          </Stack>
          <Text role="body" tone="secondary" measure="prose" style={styles.purpose}>
            Learn which starting hands to play, and the odds of hitting your draw.
          </Text>
        </Stack>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  purpose: { textAlign: 'center' },
});
