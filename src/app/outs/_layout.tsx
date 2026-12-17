import { Slot } from 'expo-router';

import { OutsTabs } from '../../outs/ui/OutsTabs';
import { AppChrome } from '../../ui/AppChrome';

/** Outs: what a draw is worth calling, from the draw's name or from the cards. */
export default function OutsLayout() {
  return (
    <AppChrome area="Outs">
      <OutsTabs />
      <Slot />
    </AppChrome>
  );
}
