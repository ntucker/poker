import { HERO } from '../table';

/** A seat as the player reads it: "Your seat", or its number counting the player's seat as 1. */
export function seatName(seat: number): string {
  return seat === HERO ? 'Your seat' : `Seat ${seat + 1}`;
}
