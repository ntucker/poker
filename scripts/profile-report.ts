/**
 * Prints the review sheet of piece C of docs/plans/opponent-model.md, as Markdown: the
 * calibration, the default player's continue shares at each open size, callers per raise beside
 * the article's, the folded-cards spike, and how far the settled hand orders moved from earlier
 * ones (an older orders.json, given as a path).
 *
 *   npx tsx scripts/profile-report.ts [earlier-orders.json]
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { handKey, handOfKey, HANDS, TOTAL_DEALS } from '../src/hands/cards';
import {
  HAND_OF_HOLDING,
  holdingIndex,
  HOLDINGS,
  HOLDINGS_OF_HAND,
  holdsAny,
} from '../src/hands/holdings';
import { seededRandom, shuffleFront } from '../src/hands/math/simulate';
import {
  ANSWERING_SEATS,
  answeringSpot,
  answeringSeatOf,
  answerTo,
  continuesAgainst,
  limpedRange,
  positionAgainst,
  OPEN_SIZES,
  PRESENTED_STACK,
  reraiseRange,
  type AnsweringSeat,
  type CallsTable,
} from '../src/opponents/calls';
import {
  REFERENCE_PROFILE,
  valueAt,
  type AfterFlopTable,
  type ReferenceProfile,
} from '../src/opponents/math/afterFlop';
import { CALIBRATION, solveCalibration, type Calibration } from '../src/opponents/math/calibration';
import { decodeCalls } from '../src/opponents/math/callsFile';
import { decodeTable } from '../src/opponents/math/tableFile';
import {
  ALL_HANDS,
  DEFAULT_PROFILE,
  MOST_BEHIND,
  openChances,
  shareOfHands,
  UNCALIBRATED,
  type PerHand,
  type Profile,
} from '../src/opponents/profile';
import { crossedHands } from '../src/opponents/range';
import { loadWorkingTable } from './afterFlopModel';
import { measureProfile, workingPricer } from './profileModel';

const MATH = join(__dirname, '../src/opponents/math');
const read = <T>(file: string) => JSON.parse(readFileSync(join(MATH, file), 'utf8')) as T;
const pct = (x: number, digits = 1) => `${(x * 100).toFixed(digits)}%`;

async function main() {
  const calls = decodeCalls(readFileSync(join(MATH, 'calls.bin')));
  const out: string[] = [];
  out.push(...calibrationSection());
  out.push(...continueSection(calls));
  out.push(...presentedSection(calls));
  out.push(...(await callersSection()));
  out.push(...foldedCardsSection(calls));
  out.push(...ordersSection());
  console.log(out.join('\n'));
}

function calibrationSection(): string[] {
  const c = read<Calibration>('calibration.json');
  return [
    '## Calibration',
    '',
    `A ${CALIBRATION.players}-player table of default players, dealt ${CALIBRATION.tables.toLocaleString('en')} times:`,
    '',
    '| Setting or total | Published (Vegas $1/$2) | Calibrated |',
    '| --- | --- | --- |',
    `| \`plays\` | (37% taken as the setting before) | ${pct(c.plays, 2)} |`,
    `| \`raises\` | (6% taken as the setting before) | ${pct(c.raises, 2)} |`,
    `| VPIP | 37% | ${pct(c.measured.vpip, 2)} |`,
    `| PFR | 6% | ${pct(c.measured.pfr, 2)} |`,
    '',
    `Found in ${c.measured.rounds} Newton rounds. Measured on the calibrated table: a seat that has not acted continues against an open ${pct(c.measured.freshContinues)} of the time and re-raises ${pct(c.training.reraises, 2)}; an opener calls a re-raise ${pct(c.measured.openerCallsReraise)} of the time.`,
    '',
    "The player's after-flop policy now trains on these ranges (shares of all hands, as cuts of the default order):",
    '',
    '| Range edge | Reference (piece B) | Calibrated |',
    '| --- | --- | --- |',
    ...Object.entries(c.training).map(
      ([key, value]) =>
        `| \`${key}\` | ${pct(REFERENCE_PROFILE[key as keyof ReferenceProfile], 2)} | ${pct(value, 2)} |`,
    ),
    '',
  ];
}

/**
 * The ranges opponents read a raise as (part 2, "presented range"), as shares of all hands: the
 * open from any seat, and each kind of seat's re-raise of an open to each size.
 */
function presentedSection(calls: CallsTable): string[] {
  const seats = Object.keys(ANSWERING_SEATS) as (keyof typeof ANSWERING_SEATS)[];
  const share = (weights: PerHand) => weights.reduce((sum, w) => sum + w, 0) / TOTAL_DEALS;
  const opens = shareOfHands(openChances(DEFAULT_PROFILE, MOST_BEHIND).raise);
  // The part of each hand's limps that are raises `tricky` moved: every raise gives up the same
  // share, which AA (raised whole without `tricky`) shows.
  const straight = openChances({ ...DEFAULT_PROFILE, tricky: 0 }, MOST_BEHIND);
  const limped = openChances(DEFAULT_PROFILE, MOST_BEHIND);
  const given = 1 - limped.raise[0]! / straight.raise[0]!;
  const displaced = limped.call.map((c, h) =>
    c > 0 ? Math.min(1, (straight.raise[h]! * given) / c) : 0,
  );
  const strongLimps = (size: number) => {
    const weights = reraiseRange(DEFAULT_PROFILE, calls, ANSWERING_SEATS.limper, size);
    return share(weights.map((w, h) => w * displaced[h]!)) / share(weights);
  };
  return [
    '## Presented ranges',
    '',
    `How every opponent reads a raise: as the default player of that seat would make it. An open, from any seat (\`positional\` is 0): ${pct(opens, 2)} of all hands. A re-raise of an open, as a share of all hands, by the kind of seat re-raising and the open's size:`,
    '',
    `| Seat | ${OPEN_SIZES.map((s) => `to ${s}`).join(' | ')} |`,
    `| --- | ${OPEN_SIZES.map(() => '---').join(' | ')} |`,
    ...seats.map(
      (name) =>
        `| ${name} | ${OPEN_SIZES.map((size) => pct(share(reraiseRange(DEFAULT_PROFILE, calls, ANSWERING_SEATS[name], size)), 2)).join(' | ')} |`,
    ),
    '',
    `A limper re-raises from what it limped with: raises it limped instead (\`tricky\`), and the hands just below its opening range. Raises it limped instead make up ${[2.5, DEFAULT_PROFILE.opensTo, 15].map((size, i) => `${pct(strongLimps(size), 0)}${i === 0 ? ' of its re-raise weight against an open' : ''} to ${size}`).join(', ')}.`,
    '',
  ];
}

/**
 * The share of each seat's range that continues, and re-raises, facing a default open to each
 * size: all hands for a seat that has not acted, its limps for a limper.
 */
function continueSection(calls: CallsTable): string[] {
  const seats = {
    button: ANSWERING_SEATS.late,
    'big blind': ANSWERING_SEATS.bigBlind,
    'limper, out of position': ANSWERING_SEATS.limper,
    'limper, in position': ANSWERING_SEATS.limperInPosition,
  };
  const sizes = [...OPEN_SIZES, PRESENTED_STACK];
  const rows = Object.entries(seats).map(([name, seat]) => {
    const cells = sizes.map((size) => {
      const { continues, reraises } = answerShares(DEFAULT_PROFILE, calls, seat, size);
      return `${pct(continues)} (${pct(reraises, 2)})`;
    });
    return `| ${name} | ${cells.join(' | ')} |`;
  });
  return [
    '## Continue shares of the default player',
    '',
    `Facing a default open (top ${pct(DEFAULT_PROFILE.raises)} plus ${pct(DEFAULT_PROFILE.tricky, 0)} weaker raises), ${PRESENTED_STACK} blinds deep, nobody else in: from early position, or from a blind behind the limper in position. Share of the seat's range that continues, and (in brackets) that re-raises: all hands for the button and big blind, the hands it limped for a limper:`,
    '',
    `| Seat | ${sizes.map((s) => (s === PRESENTED_STACK ? 'all-in' : `to ${s}`)).join(' | ')} |`,
    `| --- | ${sizes.map(() => '---').join(' | ')} |`,
    ...rows,
    '',
  ];
}

function answerShares(profile: Profile, calls: CallsTable, seat: AnsweringSeat, size: number) {
  const open = { action: 'open', behind: seat.raiserBehind } as const;
  const spot = answeringSpot(seat, size);
  const from = seat.range === 'fresh' ? ALL_HANDS : limpedRange(profile, MOST_BEHIND);
  const { raise, call } = answerTo(profile, calls, open, spot, from, spot.behind > 0);
  const range = shareOfHands(ALL_HANDS, from);
  return {
    continues: (shareOfHands(raise, from) + shareOfHands(call, from)) / range,
    reraises: shareOfHands(raise, from) / range,
  };
}

/**
 * Callers per open at the calibrated table, beside a table calibrated the same way to the
 * article's online totals (VPIP 22%, PFR 8.5%, three times the re-raises): the article says the
 * Vegas players call raises nearly twice as often, without a number.
 */
async function callersSection(): Promise<string[]> {
  const price = workingPricer(await loadWorkingTable());
  const vegas = measureProfile(DEFAULT_PROFILE, price).counts;
  const onlineBase = { ...UNCALIBRATED, reraises: 0.12 };
  const online = solveCalibration(
    (plays, raises) => measureProfile({ ...onlineBase, plays, raises }, price).counts,
    { vpip: 0.22, pfr: 0.085, tolerance: CALIBRATION.tolerance },
    { plays: 0.22, raises: 0.085 },
  );
  const onlineCounts = measureProfile(
    { ...onlineBase, plays: online.plays, raises: online.raises },
    price,
  ).counts;
  return [
    '## Callers per raise',
    '',
    'The article gives no number, only that Vegas players "call preflop raises nearly twice as often as online players". The same table, calibrated to its online totals (VPIP 22%, PFR 8.5%) with `reraises` at 12% (three times as many re-raises), gives the comparison:',
    '',
    '| Table | `plays` | `raises` | Calls of an open, per open | A fresh seat continues |',
    '| --- | --- | --- | --- | --- |',
    `| Vegas $1/$2 (default) | ${pct(DEFAULT_PROFILE.plays)} | ${pct(DEFAULT_PROFILE.raises)} | ${vegas.callersPerOpen.toFixed(2)} | ${pct(vegas.freshContinues)} |`,
    `| Online NL50/NL100 | ${pct(online.plays)} | ${pct(online.raises)} | ${onlineCounts.callersPerOpen.toFixed(2)} | ${pct(onlineCounts.freshContinues)} |`,
    '',
    `Ratio: ${(vegas.callersPerOpen / onlineCounts.callersPerOpen).toFixed(2)} times as many callers per open (the article: "nearly twice").`,
    '',
  ];
}

/**
 * Part 1, "Folded players": whether the cards of players who folded flip an answer. The answer
 * checked is the player's call or fold against one default open, with everyone between folded,
 * priced with the player's after-flop tables. Card removal weights each raiser hand by the chance
 * the folders, dealt from the cards left, all fold.
 */
function foldedCardsSection(calls: CallsTable): string[] {
  const tables: AfterFlopTable[] = HANDS.map((hand) =>
    decodeTable(readFileSync(join(MATH, 'flop', `${handKey(hand)}.bin`))),
  );
  const rows: string[] = [];
  for (const players of [6, 9]) {
    for (const hero of ['button', 'big blind'] as const) {
      const heroSeat = hero === 'button' ? players - 3 : players - 1;
      for (let raiser = 0; raiser < heroSeat; raiser++) {
        const r = foldedCardsSpot(calls, tables, players, heroSeat, raiser);
        rows.push(
          `| ${players} | ${hero} | ${seatName(raiser, players)} | ${r.flips.length === 0 ? 'none' : r.flips.join(', ')} | ${r.largest.toFixed(2)} |`,
        );
      }
    }
  }
  return [
    '## Folded cards',
    '',
    "The player calls or folds one default open, everyone between having folded. For each of the 169 hands: does weighting the raiser's hands by the chance the folders (dealt from the cards left) all fold, instead of ignoring their cards, flip calling against folding?",
    '',
    '| Players | Player in | Raiser | Hands that flip | Largest change in the call (blinds) |',
    '| --- | --- | --- | --- | --- |',
    ...rows,
    '',
  ];
}

const seatName = (seat: number, players: number) =>
  seat === players - 2 ? 'small blind' : `${players - 3 - seat} before the button`;

function foldedCardsSpot(
  calls: CallsTable,
  tables: readonly AfterFlopTable[],
  players: number,
  heroSeat: number,
  raiserSeat: number,
) {
  const profile = DEFAULT_PROFILE;
  const size = profile.opensTo;
  const raiserOpen = openChances(profile, players - 1 - raiserSeat).raise;
  // Folders before the raiser fold unraised; folders after it fold to the open.
  const foldChances = Array.from({ length: players }, (_, seat) => {
    if (seat === raiserSeat || seat >= heroSeat) return undefined;
    if (seat < raiserSeat) return openChances(profile, players - 1 - seat).fold;
    const kind = answeringSeatOf(seat, raiserSeat, players, true, 'inPosition');
    const open = { action: 'open', behind: players - 1 - raiserSeat } as const;
    const spot = answeringSpot(ANSWERING_SEATS[kind], size);
    return continuesAgainst(profile, calls, open, spot).map((c) => 1 - c);
  }).filter((f) => f !== undefined);

  const position = positionAgainst(heroSeat, raiserSeat, players);
  const seat = ANSWERING_SEATS[answeringSeatOf(heroSeat, raiserSeat, players, true, position)];
  const spot = answeringSpot(seat, size);
  const after = spot.pot + spot.owed;
  const key = { line: 'calledRaise', position: seat.position, level: 'default' } as const;
  const random = seededRandom(20261218, `folded/${players}/${heroSeat}/${raiserSeat}`);
  const flips: string[] = [];
  let largest = 0;
  HANDS.forEach((hand, h) => {
    const heroCards = HOLDINGS[HOLDINGS_OF_HAND[h]![0]!]!;
    const allFold = foldersAllFold(heroCards, foldChances, random);
    let [plain, removed, plainWeight, removedWeight] = [0, 0, 0, 0];
    HANDS.forEach((against, r) => {
      if (raiserOpen[r] === 0) return;
      const value = valueAt(tables[h]!, against, key, spot.behind / after);
      for (const holding of HOLDINGS_OF_HAND[r]!) {
        const cards = HOLDINGS[holding]!;
        if (holdsAny(holding, heroCards)) continue;
        const folds = allFold(cards[0], cards[1]);
        plain += raiserOpen[r]! * value;
        plainWeight += raiserOpen[r]!;
        removed += raiserOpen[r]! * folds * value;
        removedWeight += raiserOpen[r]! * folds;
      }
    });
    const ev = (share: number) => after * share - spot.owed;
    const [without, withFolds] = [ev(plain / plainWeight), ev(removed / removedWeight)];
    largest = Math.max(largest, Math.abs(withFolds - without));
    if (without > 0 !== withFolds > 0)
      flips.push(`${handKey(hand)} (${without.toFixed(2)} → ${withFolds.toFixed(2)})`);
  });
  return { flips, largest };
}

/** Deals of the folders sampled for each of the player's hands. */
const SAMPLES = 20_000;

/**
 * The chance every folder folds, as a function of the raiser's two cards, with the player
 * holding `heroCards`. The folders are dealt `SAMPLES` times from the other 50 cards, and every
 * raiser holding reads the same deals (those that do not use its cards), so the comparison
 * between raiser hands carries little dealing noise.
 */
function foldersAllFold(
  heroCards: readonly number[],
  foldChances: readonly Float64Array[],
  random: () => number,
): (a: number, b: number) => number {
  if (foldChances.length === 0) return () => 1;
  const deck = Array.from({ length: 52 }, (_, c) => c).filter((c) => !heroCards.includes(c));
  const cards = 2 * foldChances.length;
  // Sums of the all-fold chance over every deal, over the deals using a card, and using a pair.
  let total = 0;
  const byCard = new Float64Array(52);
  const dealsByCard = new Float64Array(52);
  const byPair = new Float64Array(52 * 52);
  const dealsByPair = new Float64Array(52 * 52);
  for (let s = 0; s < SAMPLES; s++) {
    shuffleFront(deck, cards, deck.length, random);
    let chance = 1;
    for (let f = 0; f < foldChances.length; f++) {
      chance *= foldChances[f]![HAND_OF_HOLDING[holdingIndex(deck[2 * f]!, deck[2 * f + 1]!)]!]!;
    }
    total += chance;
    for (let i = 0; i < cards; i++) {
      byCard[deck[i]!]! += chance;
      dealsByCard[deck[i]!]!++;
      for (let j = i + 1; j < cards; j++) {
        const pair = pairIndex(deck[i]!, deck[j]!);
        byPair[pair]! += chance;
        dealsByPair[pair]!++;
      }
    }
  }
  // Inclusion and exclusion: the deals that use neither of the raiser's cards.
  return (a, b) =>
    (total - byCard[a]! - byCard[b]! + byPair[pairIndex(a, b)]!) /
    (SAMPLES - dealsByCard[a]! - dealsByCard[b]! + dealsByPair[pairIndex(a, b)]!);
}

const pairIndex = (a: number, b: number) => (a < b ? a * 52 + b : b * 52 + a);

function ordersSection(): string[] {
  const earlierFile = process.argv[2];
  if (!earlierFile) return [];
  type Orders = { orders: Record<string, { order: string[] }> };
  const earlier = JSON.parse(readFileSync(earlierFile, 'utf8')) as Orders;
  const settled = read<Orders>('orders.json');
  const { plays, raises } = read<Calibration>('calibration.json');
  const rows = Object.entries(settled.orders).map(([level, { order }]) => {
    const before = earlier.orders[level]!.order.map(handOfKey);
    const after = order.map(handOfKey);
    const moved = after.filter((hand, i) => before[i] !== hand).length;
    const crossing = (cut: number) => crossedHands(before, after, [cut]).map(handKey).join(', ');
    return `| ${level} | ${moved} | ${crossing(plays) || 'none'} | ${crossing(raises) || 'none'} |`;
  });
  return [
    '## Hand orders',
    '',
    `The orders, settled together with the calibration, against those in ${earlierFile}:`,
    '',
    '| Order | Hands changing place | Crossing the calibrated `plays` cut | Crossing the calibrated `raises` cut |',
    '| --- | --- | --- | --- |',
    ...rows,
    '',
  ];
}

void main();
