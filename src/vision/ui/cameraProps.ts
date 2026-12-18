import type { CardRead } from '../reader';

export interface CardCameraProps {
  /**
   * Cards read steadily, in the order they became steady: each card comes once while the
   * camera is open. Cards that become steady in the same look come together, in no set order.
   */
  readonly onRead: (reads: readonly CardRead[]) => void;
}
