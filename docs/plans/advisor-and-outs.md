# Engineering plan: outs estimator and table advisor

Status: revised 2026-12-16 after an adversarial review (`plans/eng-review-2026-12-16.md` in the
project files; its finding ids, such as K3, are cited below).

Sources: `GOALS.md` ("Show only what changes the decision"), and in the project files
`plans/ux-principle.md` (decisions of 2026-12-16), `plans/player-model.md`,
`plans/review-2026-12-16.md`, `plans/ux-ideas-2026-12-16.md`. Mockups:
https://claude.ai/artifact/SD9LfNTgFih5Pam21rX4u7 (screens titled "New" and "Chosen").

## What is being built

1. **Outs.** Pick a draw, or pick your cards and the board. The answer is "Call when the pot is
   at least N times your call" (flush draw 4, open-ended straight 5, inside straight 11).
2. **Table, before the flop.** The oval table shows the player's seat and the dealer button.
   The player says what happened before them with one tap (Nobody in, Callers, A raise) or seat
   by seat while the hand is played. The answer is one action chip and one line that says what
   would change it.
3. **Players.** Each seat has traits (for example "raises how often"). An unset trait uses a
   default. The answer names the default it used and shows the trait value that would change the
   action. A trait that cannot change the action is shown disabled.
4. **Facing a bet on the last card.** The same answer shape, driven by the trait "bluffs when
   betting big".

### Not in this plan

- The defend screen, the bet sizer, practice drills for these features, saved named players,
  after-hand replay, a single hand-following screen.
- The seat walk after the flop. The walk and `HandState` are pre-flop only (K4).
- Straddles, side pots, short all-ins.
- The hero acting first after the flop. No piece produces the answers Bet or Check after the
  flop.
- A hand that is already made on the outs screen: it shows the made hand and no call line.
- Agreement between the Hands tiers (Play, Mid, Junk) and the table answer. The tiers are shares
  of deals and the table answer is a rule table, so they can differ for one hand (review B7).
  What Mid means (M1) stays as it is. Both are open points below.
- From `player-model.md`: the five profiles, the per-hand read, per-action trust, folded
  players' likely hands, and the action sequence as evidence. Traits stand in for them.

## Design

### One shape for every answer: `src/decision/`

Every feature returns the same value and one component draws it. The types below are the
contract between pieces; a piece does not change them without a `Plan deviations:` line.

```ts
export type Action = 'fold' | 'check' | 'call' | 'bet' | 'raise';

/** What to do. `size` is set for a raise: the total to raise to, in blinds. */
export interface Verdict {
  readonly action: Action;
  readonly size?: number;
}

/**
 * One input of a decision that the screen may not have asked for. `values` is every value
 * tried; `ordered` says they run low to high (stack depth, pot multiple, trait levels).
 */
export interface Factor<Input, Value> {
  readonly id: string;
  readonly values: readonly Value[];
  readonly ordered: boolean;
  readonly fallback: Value; // used when the input leaves it unset
  get(input: Input): Value | undefined;
  set(input: Input, value: Value): Input;
}

/** A value of a factor where the verdict changes, and the verdict there. */
export interface Flip<Value> {
  readonly value: Value;
  readonly verdict: Verdict;
}

export interface FactorResult<Input, Value> {
  readonly factor: Factor<Input, Value>;
  readonly value: Value; // the value the verdict used
  readonly assumed: boolean; // true when the input left it unset
  readonly flips: readonly Flip<Value>[]; // empty: this factor changes nothing here
}

export interface Decision<Input> {
  readonly verdict: Verdict;
  readonly factors: readonly FactorResult<Input, unknown>[];
  /** Numbers behind the verdict, shown one tap behind. Worded by the feature. */
  readonly detail: readonly Fact[];
}
export interface Fact {
  readonly id: string;
  readonly value: number;
}

export function decisionOf<Input>(
  decide: (input: Input) => Verdict,
  input: Input,
  factors: readonly Factor<Input, unknown>[],
  detail?: readonly Fact[],
): Decision<Input>;
```

- `decide` is pure, returns a `Verdict`, and reads each factor through
  `factor.get(input) ?? factor.fallback`. `decisionOf` owns the search: for each factor it
  sets each other value and calls `decide`. For an ordered factor it keeps only the nearest
  value on each side where the verdict changes. For an unordered factor it keeps every value
  that changes it.
- It changes one factor at a time. A verdict that changes only when two factors change together
  is not found; this is accepted.
- There is no separate "condition" field. A condition the screen does not ask about is a factor
  at its fallback plus its flip. For a draw, the pot multiple is that factor: the verdict is
  `call` at the fallback "enough", and the flip says `fold` below N.
- Wording lives only in the feature: each feature passes `describe` functions to the panel.
  `Flip.value` is data, so a tap on a flip can save it (`factor.set`).
- `AnswerPanel` (`src/decision/ui/`) draws a `Decision`: the action chip with the size, one line
  from the first factor that has a flip, rows for the other factors with flips, and factors
  without flips as disabled rows. `detail` opens from an info button.
- `ActionChip` wraps `src/ui/Chip`. `Chip` gains action colors named in `src/brand/palette.ts`:
  fold uses the junk color, check and call the play color, bet and raise coral. The chip shows
  the action as a word (the owner chose words for the five actions).
- Rows for assumed values and flips are visible text, as in the approved mockups. Longer
  explanations stay in tooltips.
- `VerdictPanel` and the tiers stay as they are, on the Hands screens only.

### Cards shared by the new screens: `src/hands/`

- `evaluate.ts` gains `cardNumber(card: Card): number` beside `cardOf`, the one converter from a
  screen `Card` to the evaluator's 0 to 51 (m6).
- `src/hands/exactCards.ts` owns the search-param format for exact cards (hole cards and board):
  two characters per card, rank then suit, joined with no separator (`AhKd`, `Kh7h2c`), with
  `parseCards` and `formatCards`. `src/hands/pick.ts` keeps the rank-only starting hand.
- `src/hands/ui/BoardCards.tsx` draws board cards flat in a row; `src/ui/CardPicker.tsx` picks
  exact cards. Both are added to the lint list of files that may import `PlayingCard` (m5).

### Outs math: `src/outs/`

- `price.ts`: `multipleNeeded(winChance) = (1 - w) / w`, the smallest pot, in calls, that makes a
  call break even, and its inverse `winChanceNeeded(multiple) = 1 / (multiple + 1)`. Nothing
  else restates either rule. "Pot" always means everything the caller can win: the middle plus
  every bet made this round. This holds for any number of callers before the player; players
  still to act behind are not modeled, and the tooltip says so.
- `draws.ts`: six draws as data, `{ id, outs }`: `inside-straight` 4, `two-overcards` 6
  (both hole cards higher than the board), `open-ended` 8, `flush` 9, `flush-inside` 12,
  `flush-open-ended` 15. Derived, never stored:
  - shown multiple: `Math.round((47 - outs) / outs)`, from integers (J6). Tests pin 11, 7, 5,
    4, 3, 2, and the same six with 46 unseen. Street changes no shown number for these draws,
    so quick pick has no street input.
  - one short: the shown multiple minus 1.
  - all-in on the flop: `multipleNeeded(1 - C(47 - outs, 2) / C(47, 2))`, rounded the same
    way, with `choose` from `src/hands/math/odds.ts`. Tests pin 5, 3, 2, 2, 1, 1 (J5).
- `count.ts`: `outsOf(hole, board)` for real cards (K6). An out is an unseen card after which
  the player's score category is higher than it is now, and also higher than the category of
  the board cards alone with that card. Each out goes to one group, the highest category it
  makes. A card that makes a pair counts only when the pair is the highest pair possible on that
  board. Returns the groups with their cards. Tests: A♥9♥ on K♥7♥2♣ is 9 flush and 3 aces;
  9♠9♦ on K♥7♥2♣ is 2; A♠K♦ on 5-6-7-8 counts no straight outs; a made flush reports the made
  hand and no outs.
- `decideDraw(outs)`: zero outs is `fold` with no factor. Otherwise the pot-multiple factor as
  described above. The screen asks for no money amounts: the player compares the piles.

### Table and hand state: `src/table/`

Two owners, as decided in the player-model plan.

- `table.ts`, the game: the player count (the existing `Settings.players`), the dealer seat, the
  seats. The player is seat 0. Seat numbers run in the order of play: seat 1 acts after seat 0.
  `nextHand(table)` moves the dealer button to the next seat number. When the player count
  changes, the dealer returns to seat 0 and data for removed seats is dropped.
- `order.ts` owns betting order before the flop (J3). With three or more players the small
  blind is the seat after the dealer, the big blind the seat after that, and the seat after the
  big blind acts first. With two players the dealer is the small blind and acts first. Tests
  hold the full order for 2, 3 and 9 players as fixtures.
- `size.ts` owns raise sizes (K5): `RaiseSize = 'small' | 'big' | 'allIn'`, where `small` is a
  raise to 3 blinds or less. The rules compare `RaiseSize` values and never a number of blinds.
  `OPEN_BLINDS = 3` and "plus 1 for each caller" (the size the app tells the player to raise
  to) also live here.
- `hand.ts`, one hand before the flop: `HandState = { actions: readonly SeatAction[] }`,
  `SeatAction = { seat; kind: 'fold' | 'call' | 'raise'; size?: RaiseSize }` (the big blind's
  check is a `call` of nothing more). Everything else is derived by pure functions and never
  stored: who is in, who acts next, and the `Situation`. `act` appends, `undo` removes the last
  action, and `restFold` folds every seat from the next to act up to, not including, the player
  (or to the end of the round when the player has acted).
- `Situation` is the interface between the table and the rules (J2):

  ```ts
  type HeroIn = 'nothing' | 'smallBlind' | 'bigBlind' | 'called' | 'raised';
  type Situation =
    | { kind: 'unopened'; heroIn: HeroIn }
    | { kind: 'callers'; heroIn: HeroIn; count: number }
    | {
        kind: 'raise' | 'reraise';
        heroIn: HeroIn;
        size: RaiseSize;
        callers: number; // players who called this raise
        raiser?: number; // seat, when known
      };
  ```

  The one-tap buttons build a `Situation` with `heroIn` from the player's seat and no raiser.
  `situationOf(hand, table)` derives one from the walk and returns `undefined` when it is not
  the player's turn (the panel then keeps the last answer, dimmed). The big blind with everyone
  folded has no decision.

- `position.ts`: `seatsBehind(table)`, how many players act after the player before the flop.
  Rules use this number, not names such as "early". The player count reaches the rules only
  through it.
- Saved on the device as a Reactive Data Client entity `TableSession` (the table and the
  pre-flop actions), in the pattern of `src/resources/Settings.ts`. Every load validates each
  field and falls back to the default, so later pieces can add fields.
- The player's cards travel in the `hand` search param (`src/hands/pick.ts`), as on the Hands
  screens. "New hand" on the screen is the one place that clears the param, clears the actions
  and calls `nextHand`.

### Pre-flop rules: `src/preflop/`

- The verdict comes from a rule table. It does not compare all-in win rate with pot odds (B1).
- `rules.ts` holds the policy as data. A rule is keyed by `Situation` kind and `HeroIn`, and
  lists entries of `{ kind: HandKind id; from?: hand }`: the kinds it applies to, and for a kind
  that is split, the weakest hand of that kind it applies to. The order inside a kind is the
  existing all-in win share at 9 players (`winRate`), so "higher hand" is defined (J1). Each
  rule gives the action and its limits: the most `seatsBehind` to open from, the largest
  `RaiseSize` to call, the callers needed, the stack depth needed.
- `decidePreflop(input)` is the pure `decide`. Its factors: stack depth (ordered: under 60
  blinds, 60 or more; fallback 60 or more), and, from piece G, the raiser's `raises` trait.
- Shape tests, not opinion tests: every hand has a rule in every situation; a hand that opens
  with k players behind also opens with fewer; within a kind a higher hand never gets a weaker
  action; AA never folds; 72 offsuit never puts in more chips than it must.
- Raise answers carry a size from `size.ts`.

### Players: `src/opponents/` (piece G)

- `traits.ts`: each trait is data: `id`, three ordered levels, the default level. `raises`
  (rarely, sometimes, a lot; default sometimes) and `bluffsBig` (rarely, sometimes, often;
  default rarely). Each becomes a `Factor`.
- Seats are anonymous and last for the session. `TableSession` gains the levels the player set,
  per seat.
- Only the seat the situation depends on contributes factors: the raiser before the flop, the
  bettor on the last card. After a one-tap "A raise" the raiser is unknown; the panel asks
  "which seat?" only when the `raises` factor has a flip.

### Facing a bet on the last card: `src/postflop/` (piece H)

- `range.ts`: the bettor's holdings are every two-card hand the seen cards allow (990), scored
  with `evaluate`. Value hands are the strongest 30% of them. Bluffs are taken from the weakest
  holdings and weighted so that they make the bluff share of the betting range. The shares by
  `bluffsBig` level are 10%, 22% and 40% (none sits on a call line of 1/3, 1/4 or 1/5). These
  four numbers are policy constants in this file.
- The win chance is the weighted share of that range the player's hand beats; a tie counts
  half. The answer has the outs form: the pot-multiple factor with N from `multipleNeeded`. No
  pot input. Above 20 the verdict is `fold`.
- The bettor is picked with one tap on a seat. The board uses `exactCards` and `CardPicker`.

### Screens and navigation

- Routes: `src/app/outs/_layout.tsx`, `outs/index.tsx` (quick pick), `outs/hand.tsx` (my hand);
  `src/app/table/_layout.tsx`, `table/index.tsx`. URLs `/outs`, `/outs/hand`, `/table` (K1).
- `BottomNav` in `src/ui/AppChrome.tsx` becomes real links with the current tab from the path.
  The second tab is named "Table" (K2, m9).
- Every answer state is reachable by URL (draw id, cards, situation as search params, read
  after the first render), so the layout test can open it.
- One tap on a seat opens that seat's sheet (Silk `Dialog` sheet). The sheet holds "dealer
  button here" and, from piece G, the traits. During the walk the highlighted seat is acted on
  with the three buttons, not by tapping it (J9).
- The rank pad now private to `src/app/(hands)/index.tsx` moves to `src/hands/ui/RankPad.tsx`
  and both screens use it.

## Pieces

Each piece is one PR that passes `yarn check` and the layout test, with unit tests beside the
code. A and C touch no common file and start together. B can run beside C and D.

### Piece A: outs quick pick

`src/decision/` types, `decisionOf`, `ActionChip`, `AnswerPanel`; `src/outs/price.ts`,
`draws.ts`, `decideDraw`; the route `/outs` from the mockup "New: pick the draw, count the pot
in calls", with the one-short and all-in lines derived per draw; `BottomNav` as links with Outs
enabled. The player count is not an input here. This piece also changes `e2e/layout.spec.ts`
to open a list of extra URLs with search params, and adds `/outs?draw=flush`; later pieces add
their answer URLs to that list. This plan approves that change to `e2e/`.

### Piece B: outs from my cards

Needs A. `cardNumber`, `exactCards`, `BoardCards`, `CardPicker`, `src/outs/count.ts`, and
`/outs/hand`: pick two hole cards and three or four board cards, see the outs in groups and the
multiple needed.

### Piece C: table and hand state

Needs nothing. `src/table/` and the `TableSession` entity with the tests named above. No
screens.

### Piece D: table screen

Needs A and C. `/table` with the Table tab enabled: the oval table, the player's seat, the
dealer button, the seat sheet with "dealer button here", `RankPad` extracted and used to pick
the hand, "New hand". "When do I play this?" on the Hands screen opens `/table?hand=…`. Android
device check.

### Piece E: pre-flop rules and the one-tap answer

Needs D. `src/preflop/`, the three situation buttons, and `AnswerPanel` on `/table`. **This PR
does not autoland: it waits for the person.** Its description lists every rule value with its
source, for the owner to read.

### Piece F: live seat walk

Needs E. One seat is highlighted in betting order, with Fold, Check / Call, Bet / Raise (then
small, big or all-in), Rest fold and undo. The answer updates when it is the player's turn.
The one-tap buttons stay as the shortcut. Android device check.

### Piece G: seat traits

Needs F. `src/opponents/`, traits in the seat sheet, `raises` read by the pre-flop rules, and
the assumed, flip and disabled rows from the mockup "New: a player you have not set". Android
device check.

### Piece H: facing a bet on the last card

Needs B and G. `src/postflop/`, `bluffsBig`, and the river state on `/table`. **This PR does
not autoland: it waits for the person.** Its description lists the four policy constants.

## Open points for the owner

1. The pre-flop rule values (piece E) and the range constants (piece H) are opinions. Those two
   PRs wait for the owner.
2. The one-tap buttons stay beside the seat walk. Planner's assumption.
3. A card that makes a pair counts as an out only as the highest pair. With it, A♥9♥ on K♥7♥2♣
   has 12 outs and needs 3 times; without it, 9 outs and 4 times.
4. Traits stand in for the profiles, current read and per-action trust of `player-model.md`.
   The last-card range ignores what the bettor did earlier in the hand.
5. The Hands tiers and the table answer can disagree for one hand. Deciding which one changes is
   a later plan.
6. Reading an opponent's draw (`GOALS.md`, goal 2) waits for the defend screen.
