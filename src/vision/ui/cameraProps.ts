import type { Card } from '../../hands/cards';

export interface CardCameraProps {
  /**
   * The cards steady in each look, in no set order. A card comes again with every look while it
   * stays steady, so the page leaves out the cards it already has.
   */
  readonly onRead: (cards: readonly Card[]) => void;
  /** What to show the camera, under its view while it reads. */
  readonly hint: string;
}
