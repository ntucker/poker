/**
 * Calibrating the default profile (part 1, "Where the defaults come from"): what
 * `scripts/calibrate.ts` aims at and how, so its output (`calibration.json`) carries a
 * fingerprint of every input, and the staleness test can recompute it.
 */
import { ANSWERING_SEATS, OPEN_SIZES, PRESENTED, PRESENTED_STACK } from '../calls';
import { RERAISE_TIMES, UNCALIBRATED, type Profile } from '../profile';
import headsUp from '../../hands/math/headsup.json';
import { fingerprint, GAME_INPUTS, type ReferenceProfile } from './afterFlop';

/** Raise this when calibration changes what it computes. */
export const CALIBRATION_VERSION = 5;

/**
 * The published totals of Las Vegas $1/$2 games (PokerNews, 2017): VPIP 37%, PFR 6%, at a full
 * table. The table is dealt `tables` times from `seed` for each candidate, and calibration stops
 * when both totals are within `tolerance`.
 */
export const CALIBRATION = {
  vpip: 0.37,
  pfr: 0.06,
  players: 9,
  tables: 200_000,
  seed: 20261218,
  tolerance: 0.0005,
} as const;

/** Every input of `calibration.json`: the working table's and the orders' fingerprints included. */
export const calibrationInputs = (ordersFingerprint: string) => ({
  version: CALIBRATION_VERSION,
  game: fingerprint(GAME_INPUTS),
  // The all-in shares price calls at zero chips behind.
  headsUp: fingerprint(headsUp),
  orders: ordersFingerprint,
  uncalibrated: UNCALIBRATED,
  target: CALIBRATION,
  presented: { stack: PRESENTED_STACK, sizes: OPEN_SIZES, seats: ANSWERING_SEATS },
  reraiseTimes: RERAISE_TIMES,
});

/** Every input of `calls.bin`: the calibration's fingerprint and the profile it set. */
export const callsInputs = (calibrationFingerprint: string, profile: Profile) => ({
  version: CALIBRATION_VERSION,
  calibration: calibrationFingerprint,
  profile,
  presented: PRESENTED,
});

/** What `scripts/calibrate.ts` writes. */
export interface Calibration {
  readonly fingerprint: string;
  readonly plays: number;
  readonly raises: number;
  /**
   * The ranges the player's after-flop policy is trained on (part 3), as shares of all hands,
   * measured on the calibrated table: `continues` is the share of hands that continue facing an
   * open, `reraises` the share that re-raise it, and `callsReraise` the cut below which an opener
   * calls a re-raise (`raises` times the share of openers that call one). `othersCallFrom` and
   * `othersCallTo` are the band the other seats that call a re-raise hold: the points of the
   * default order holding 10% and 90% of their hands (part 3, "Projection").
   */
  readonly training: ReferenceProfile;
  /** What the calibrated table counted, for the review sheet. */
  readonly measured: {
    readonly rounds: number;
    readonly vpip: number;
    readonly pfr: number;
    readonly callersPerOpen: number;
    readonly openerCallsReraise: number;
  };
}

/**
 * Finds the `plays` and `raises` where `measure` gives the target VPIP and PFR, by Newton steps
 * with a Jacobian from steps of `step`. `measure` must deal the same cards for every candidate,
 * so its noise does not move the steps.
 */
export function solveCalibration(
  measure: (plays: number, raises: number) => { vpip: number; pfr: number },
  target: { vpip: number; pfr: number; tolerance: number },
  start: { plays: number; raises: number },
  step = 0.01,
  rounds = 10,
): { plays: number; raises: number; vpip: number; pfr: number; rounds: number } {
  let { plays, raises } = start;
  for (let round = 1; ; round++) {
    const at = measure(plays, raises);
    const miss = [at.vpip - target.vpip, at.pfr - target.pfr] as const;
    if (Math.max(Math.abs(miss[0]), Math.abs(miss[1])) <= target.tolerance) {
      return { plays, raises, ...at, rounds: round };
    }
    if (round === rounds) throw new Error(`calibration missed by ${miss.join(', ')}`);
    const byPlays = measure(plays + step, raises);
    const byRaises = measure(plays, raises + step);
    // Each column: how VPIP and PFR move per unit of the setting.
    const [a, c] = [(byPlays.vpip - at.vpip) / step, (byPlays.pfr - at.pfr) / step];
    const [b, d] = [(byRaises.vpip - at.vpip) / step, (byRaises.pfr - at.pfr) / step];
    const det = a * d - b * c;
    plays -= (d * miss[0] - b * miss[1]) / det;
    raises -= (a * miss[1] - c * miss[0]) / det;
    raises = Math.min(Math.max(raises, 0), 1);
    plays = Math.min(Math.max(plays, raises), 1);
  }
}
