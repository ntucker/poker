import { Slot } from 'expo-router';

import { HandsTabs } from '../../hands/ui/HandsTabs';
import { PlayerRow } from '../../players/PlayerRow';
import { AppChrome } from '../../ui/AppChrome';

/** Hands: the player count, then lookup, chart or practice. */
export default function HandsLayout() {
  return (
    <AppChrome area="Hands">
      <PlayerRow />
      <HandsTabs />
      <Slot />
    </AppChrome>
  );
}
