import type { CardRead } from '../reader';

export interface CardCameraProps {
  /**
   * Cards read steadily, in the order seen: each card comes once while the camera is open, and
   * cards read in the same look come together.
   */
  readonly onRead: (reads: readonly CardRead[]) => void;
}
