import { Slot } from 'expo-router';

import { AppChrome } from '../../ui/AppChrome';

/** Outs: what a draw is worth calling. */
export default function OutsLayout() {
  return (
    <AppChrome area="Outs">
      <Slot />
    </AppChrome>
  );
}
