import { Slot } from 'expo-router';

import { PlayerRow } from '../../players/PlayerRow';
import { AppChrome } from '../../ui/AppChrome';

/** Table: the player count, then the hand being played at the player's table. */
export default function TableLayout() {
  return (
    <AppChrome area="Table">
      <PlayerRow />
      <Slot />
    </AppChrome>
  );
}
