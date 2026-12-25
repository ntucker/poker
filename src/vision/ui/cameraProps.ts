import type { Card } from '../../hands/cards';

export interface CardCameraProps {
  /**
   * Cards read steadily, in the order they became steady: each card comes once while the
   * camera is open. Cards that become steady in the same look come together, in no set order.
   */
  readonly onRead: (cards: readonly Card[]) => void;
  /** What to show the camera, under its view while it reads. */
  readonly hint: string;
}
