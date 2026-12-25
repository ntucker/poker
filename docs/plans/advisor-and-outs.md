# Engineering plan: outs estimator and table advisor

Status: revised 2026-12-16 after an adversarial review (`plans/eng-review-2026-12-16.md` in the
project files; its finding ids, such as K3, are cited below), and again 2026-12-17 after a second
review that traced each choice to its source and checked the math by running it. Pieces A to G
are built; piece H is PR 19. The walk after the flop, which this plan left out, is planned in
`after-flop.md`.

**Spikes.** Where a piece lists a spike, the builder answers that question first, by trying it,
and writes the answer and the choice it led to in the PR description. A spike may change a value
or a UI detail inside its piece; a change to a contract type still needs a `Plan deviations:`
line.

Sources: `GOALS.md` ("Show only what changes the decision"), `ux-principle.md` (decisions of
2026-12-16), `player-model.md`, and in the project files `plans/review-2026-12-16.md` and
`plans/ux-ideas-2026-12-16.md`. Mockups:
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
  after-hand replay. A single hand-following screen (`after-flop.md` makes the Table tab follow one
  hand through the river; one screen in place of the tabs stays open).
- The seat walk after the flop. The walk and `HandState` are pre-flop only here (K4); the walk
  after the flop is `after-flop.md`, which this cut contradicted (`player-model.md` records every
  stage).
- Straddles, side pots, short all-ins.
- The hero acting first after the flop. No piece produces the answers Bet or Check after the
  flop; nor does `after-flop.md`, which leaves them to advice from the opponent model.
- A made straight or better on the outs screen: it shows the made hand and no call line. Where
  the line sits for smaller made hands is a spike in piece B.
- Agreement between the Hands tiers (Play, Mid, Junk) and the table answer. The tiers are shares
  of deals and the table answer is a rule table, so they can differ for one hand (review B7).
  What Mid means (M1) stays as it is. Both are open points below.
- From `player-model.md`: the five profiles, the per-hand read, per-action trust, folded
  players' likely hands, and the action sequence as evidence. Traits stand in for them. The
  saved hand keeps a list of actions per stage from the first build, as `player-model.md`
  decides, even though only the pre-flop list is filled.

## Design

### One shape for every answer: `src/decision/`

Every feature returns the same value and one component draws it. The types below are the
contract as first planned; a piece did not change them without a `Plan deviations:` line.

> **Superseded.** The live contract is `src/decision/decision.ts` and its doc comments. Since this
> sketch, factors carry a per-feature id and value type (`Decision<Input, Values, FactId>`),
> `detail` is a `Facts<FactId>` record that `decisionOf` requires, and `Wording.factors` holds
> function-property words per factor id, read through `rowOf`, `flipOf` and `resultFor`. Copy
> types from that file, not from this block.

```ts
export type Action = 'fold' | 'check' | 'call' | 'bet' | 'raise';

/**
 * What to do. `size` is set for a raise. An open is a total in blinds; a raise over someone
 * else's raise is a multiple of their raise-to, so it is legal whatever that raise was (a
 * bucket such as "small" can hold raises with different minimum re-raises).
 */
export type RaiseTo = { readonly blinds: number } | { readonly timesTheirRaise: number };
export interface Verdict {
  readonly action: Action;
  readonly size?: RaiseTo;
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

/**
 * The first value of a factor, moving away from the current value, where the verdict changes;
 * the verdict there, and the input with that value set (a tap on the flip saves `input`).
 */
export interface Flip<Input, Value> {
  readonly value: Value;
  readonly verdict: Verdict;
  readonly input: Input;
}

export interface FactorResult<Input, Value> {
  readonly factor: Factor<Input, Value>;
  readonly value: Value; // the value the verdict used
  readonly assumed: boolean; // true when the input left it unset
  readonly flips: readonly Flip<Input, Value>[]; // empty: this factor changes nothing here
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

/** The words for one decision. Each feature supplies its own; the panel only lays them out. */
export interface Wording<Input> {
  verdict(decision: Decision<Input>): string; // e.g. "Raise to 4"
  factor(result: FactorResult<Input, unknown>): string; // row label with the value used
  flip(result: FactorResult<Input, unknown>, flip: Flip<Input, unknown>): string; // the line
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
- Two verdicts are the same when `action` and `size` are both equal.
- Verdicts and flip boundaries use exact values. Rounding is only for words: a rounded number
  on screen reads as an estimate ("about 4 times") and the exact value sits in `detail`.
- Each factor's value has the type its id names, so code never narrows `unknown`
  (`src/decision/decision.ts`).
- A factor can have a value the player set (`assumed: false`) and still show a flip: the number
  of players behind, the callers and the raise size are factors this way, so an unopened Raise
  gets the line "with 2 more players behind: fold".
- It changes one factor at a time. A verdict that changes only when two factors change together
  is not found; this is accepted.
- There is no separate "condition" field. A condition the screen does not ask about is a factor
  at its fallback plus its flip. On quick pick (piece A) the pot multiple is that factor: its
  values run from 1 to 30 in steps of 0.1, the fallback is 30, the verdict there is `call`, and
  the flip is the largest value that folds. Quick pick has no street, and the exact threshold
  moves with it (a flush needs 4.22 with 47 unseen cards, 4.11 with 46), so it uses the larger,
  flop value, which is safe on either street: 4.2 folds a flush and 4.3 calls. The line reads
  "call when the pot is about 4 times your call", and `detail` gives both exact values. On
  `/outs/hand` the board length gives the street and the exact threshold for it. Tests pin
  prices on both sides of each fractional threshold. Where the screen has the price (pieces B and H) the pot multiple is a
  set value, not a fallback, so the verdict is definite and a trait can flip it.
- Wording lives only in the feature, in its `Wording`, which it passes to the panel.
- `AnswerPanel` (`src/decision/ui/`) draws a `Decision`: the action chip with the size, one line
  from the first factor that has a flip (factors are listed in the order the feature wants them to
  lead; which pre-flop factor leads is a spike in piece E), rows for the other factors with flips,
  and factors without flips as disabled rows. `detail` opens from an info button.
- `ActionChip` wraps `src/ui/Chip`. `Chip` gains action colors named in `src/brand/palette.ts`:
  fold uses the junk color, check and call the play color, bet and raise coral. `coral` differs
  between dark and light, so the palette gets chip fill and ink entries for each scheme rather
  than reusing one value. The chip shows the action as a word (the owner chose words for the
  five actions).
- Rows for assumed values and flips are visible text, as in the approved mockups. Longer
  explanations stay in tooltips.
- `VerdictPanel` and the tiers stay as they are, on the Hands screens only.

### Cards shared by the new screens: `src/hands/`

- `src/hands/math/evaluate.ts` gains `cardNumber(card: Card): number` beside `cardOf`, the one
  converter from a screen `Card` to the evaluator's 0 to 51 (m6). The private `cardsOf` in
  `src/hands/math/simulate.ts` is rewritten to use it.
- `src/hands/exactCards.ts` owns the search-param format for exact cards (hole cards and board):
  two characters per card, rank then suit, joined with no separator (`AhKd`, `Kh7h2c`), with
  `parseCards` and `formatCards`. It also owns the one validation rule that URLs and pickers
  share: no card twice across hole cards and board, two hole cards, and a board of the lengths
  the screen supports (3 or 4 on `/outs/hand`, 5 on the river). Invalid input shows the picker,
  never an answer. `src/hands/pick.ts` keeps the rank-only starting hand.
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
  - shown multiple: `Math.round((47 - outs) / outs)`, from integers (J6), worded as an
    estimate ("about 4"); the call or fold itself uses the exact value. Tests pin 11, 7, 5,
    4, 3, 2, and the same six with 46 unseen. Street changes no shown number for these draws,
    so quick pick has no street input.
  - one short: the shown multiple minus 1.
  - all-in on the flop: `multipleNeeded(1 - C(47 - outs, 2) / C(47, 2))`, with `choose` from
    `src/hands/math/odds.ts`. From 2 up it is rounded like the shown multiple; under 2 it is
    rounded up to one decimal, since a pot of 1.1 times the call does not pay 12 outs (exact
    1.22); at 1 or less it is worded "any price", since the pot always holds at least your
    call. Tests pin 5, 3, 2, 1.9, 1.3 and "any price" (exact 5.07, 3.14, 2.18, 1.86, 1.22,
    0.85; J5).
- `count.ts`: `outsOf(hole, board)` for real cards (K6). Category means the hand category of
  the evaluator's score (pair, two pair, straight, ...). For each unseen card, compare two
  gains: the player's (category with the card minus category now) and the board's own (category
  of the board cards alone with the card minus without it). The card is an out when the
  player's gain is larger than the board's. A card whose gain is a single pair counts only when
  it pairs a hole card and outranks every board card. Each out goes to one group, the category
  it makes. Returns the groups with their cards. Tests pin:
  - A♥9♥ on K♥7♥2♣: 12 (9 flush, 3 aces).
  - 9♠9♦ on K♥7♥2♣: 2.
  - A♠K♠ on K♦7♥2♣: 5 (3 aces, 2 kings).
  - K♠Q♠ on J♦7♥2♣: 6.
  - A♠K♦ on 5♣6♦7♥8♠: no straight outs.
  - 9♥8♥ on 7♥6♥5♣: reports the made straight and no call line.
- Spike in B: a four-card board where the card completes the board's own straight or flush and
  the player's hand beats it (both gains equal; the rule above drops it). Decide whether such a
  card counts, pin one example, and say what a made pair (9♠9♦ above) shows.
- Outs are cards that improve the hand, not cards that win the pot: an ace for A♥9♥ on K♥7♥2♣
  still loses to a king. The outs screens answer on the stated condition "if these cards win",
  printed on the answer itself, and need no opponent input.
- `decideDraw(outs, multiple?)`: the pot-multiple factor, at its fallback on quick pick and set
  from the price on `/outs/hand`. With zero outs there is no draw to price: the screen says so
  and shows no chip, since a hand with no outs can already be ahead.

### Table and hand state: `src/table/`

Two owners, as decided in the player-model plan.

- `table.ts`, the game: the player count (the existing `Settings.players`), the dealer seat, the
  seats. The player is seat 0. Seat numbers run in the order of play: seat 1 acts after seat 0.
  `nextHand(table)` moves the dealer button to the next seat number. The table stores the
  player count it was built for; when `Settings.players` differs on load (it is changed on the
  Hands screens too), the dealer returns to seat 0, data for removed seats is dropped and the
  hand's actions are cleared. Moving the dealer button by hand also clears the hand's actions,
  since blinds and order depend on it.
- `order.ts` owns betting order before the flop (J3). With three or more players the small
  blind is the seat after the dealer, the big blind the seat after that, and the seat after the
  big blind acts first. With two players the dealer is the small blind and acts first. Tests
  hold the full order for 2, 3 and 9 players as fixtures.
- `size.ts` owns the type `RaiseSize = 'small' | 'big' | 'allIn'` (K5). The rules compare
  `RaiseSize` values and never a number of blinds. Which number of blinds counts as small, and
  the size the app tells the player to raise to, are policy and live in `src/preflop/`. Buckets
  are for strategy only; a size the app tells the player is a `RaiseTo`, never derived from a
  bucket.
- `hand.ts`, one hand. An ordered list of actions per stage, as `player-model.md` decides; this
  plan fills only `preflop`, and `after-flop.md` fills the rest:

  ```ts
  type SeatAction = { seat: number; kind: 'fold' | 'call' | 'raise'; size?: RaiseSize };
  type HandState = {
    stages: { preflop: readonly SeatAction[] } & Partial<
      Record<'flop' | 'turn' | 'river', readonly SeatAction[]>
    >;
  };
  ```

  The big blind's check is a `call` of nothing more. Everything else is derived by pure
  functions and never stored: who is in, who acts next, and the `Situation`. `act` appends,
  `undo` removes the last action, and `restFold` folds every seat from the next to act up to,
  not including, the player (or to the end of the round when the player has acted).

- `Situation` is the interface between the table and the rules (J2):

  ```ts
  type HeroIn = 'nothing' | 'smallBlind' | 'bigBlind' | 'called' | 'raised';
  type Situation =
    | { kind: 'unopened'; heroIn: HeroIn }
    | { kind: 'callers'; heroIn: HeroIn; count?: number }
    | {
        kind: 'raise' | 'reraise';
        heroIn: HeroIn;
        size?: RaiseSize;
        callers?: number; // players who called this raise
        raiser?: number; // seat, when known
      };
  ```

  `count`, `size` and `callers` are optional because one tap does not give them. The pre-flop
  rules read each through a factor with a fallback (one caller, a small raise, no callers), so
  the answer states what it assumed and what would change it, and a tap on that row sets it.
  The one-tap buttons build a `Situation` with `heroIn` from the player's seat and no raiser.
  `situationOf(hand, table)` derives one from the walk at any point: before the player's turn,
  as if every seat still to act before the player folds (the `restFold` result), so the answer
  updates as seats are entered (`ux-principle.md`, live entry). It returns `undefined` only when
  the player has no decision left in the round: folded, round over, or the big blind with
  everyone folded.

- `position.ts`: `seatsBehind(table)`, how many players act after the player before the flop.
  Rules use this number, not names such as "early". The rule input also carries the player
  count, which the owner listed as a key of the rule table (`ux-principle.md`, decision 1):
  the big blind facing a raise is the same `Situation` at 2 and at 9 players.
- Saved on the device as a Reactive Data Client entity `TableSession` (the table and the
  hand's actions), in the pattern of `src/resources/Settings.ts`. Every load validates each
  field and falls back to the default, so later pieces can add fields.
- The player's cards travel in the `hand` search param (`src/hands/pick.ts`), as on the Hands
  screens. "New hand" on the screen is the one place that clears the param, clears the actions
  and calls `nextHand`.

### Pre-flop rules: `src/preflop/`

- The verdict comes from a rule table. It does not compare all-in win rate with pot odds (B1).
- `rules.ts` holds the policy as data, and every policy number lives here or in
  `src/preflop/policy.ts`: the open size, the raise-to size per caller, the blinds that count as
  a small raise, the stack depth that matters. A rule is keyed by `Situation` kind and `HeroIn`,
  and lists entries of `{ kind: HandKind id; from?: hand }`: the kinds it applies to, and for a kind
  that is split, the weakest hand of that kind it applies to. The order inside a kind is the
  existing all-in win share at 9 players (`winRate`), so "higher hand" is defined (J1). Each
  rule gives the action and its limits: the most `seatsBehind` to open from, the largest
  `RaiseSize` to call, the callers needed, the stack depth needed, and how the answer moves with
  the raiser's `raises` level (default: sometimes). That last column is written and reviewed in
  piece E even though the trait is set only from piece G.
- `decidePreflop(input)` is the pure `decide`. Its factors, all ordered, in the order the answer
  leads with them (spike in E): raise size, stack depth (two levels split at a policy number),
  the raiser's `raises` level, callers or caller count, and players behind.
- Spikes in E: whether any rule needs the player count beyond `seatsBehind`, and which factor
  leads the line.
- Shape tests, not opinion tests: every hand has a rule in every situation; a hand that opens
  with k players behind also opens with fewer; within a kind a higher hand never gets a weaker
  action; AA never folds; 72 offsuit never puts in more chips than it must.
- Raise answers carry a `RaiseTo` from `src/preflop/policy.ts`: blinds for an open, a multiple of
  their raise-to over a raise, so the one-tap "A raise" needs no amount.

### Players: `src/opponents/` (piece G)

- `traits.ts`: each trait is data: `id`, three ordered levels, the default level. `raises`
  (rarely, sometimes, a lot; default sometimes) and `bluffsBig` (rarely, sometimes, often;
  default rarely). Each becomes a `Factor`.
- Seats are anonymous and last for the session. `TableSession` gains the levels the player set,
  per seat.
- Only the seat the situation depends on contributes factors: the raiser before the flop, the bettor
  on the last card. Piece G adds no rule values: it stores the levels and passes the raiser's level
  to the rules from piece E. After a one-tap "A raise" the raiser is unknown; the panel asks "which
  seat?" only when the `raises` factor has a flip.

### Facing a bet on the last card: `src/postflop/` (piece H)

- `range.ts`: the bettor's holdings are every two-card hand the seen cards allow (990), scored
  with `evaluate`. Value hands are the strongest 30% of them. Bluffs are taken from the weakest
  holdings, a pool of the weakest 30%, and weighted so that they make the bluff share of the
  betting range. The shares by `bluffsBig` level are 10%, 22% and 40%. These numbers, the
  pool size and the "fold above 20" cap below are the piece's policy constants, all in this
  file and all listed in its PR.
- The win chance is the weighted share of that range the player's hand beats; a tie counts
  half. N is `multipleNeeded(win chance)`. Its words round half up after adding 1e-9 so float
  error cannot move them (40% reads "about 2", not 1). The player enters the price (pot and
  bet), the same input as `/outs/hand`, so the pot multiple is a set value and `bluffsBig` can
  flip the verdict, as the mockup "New: a player you have not set" shows. The verdict compares
  the price with the exact N; the rounded N is only for words. When the exact N is above 20 the
  verdict is `fold` whatever the price: the cap is policy, not display.
- Heads-up only. The answer is definite only when the bettor is the one other player still in:
  from the walk when it has the stages, or confirmed with one tap ("only you two left?")
  otherwise. With a third player still in, the screen shows no chip and says the answer covers
  two players. Test: a three-way river gets no single-bettor answer.
- The player's exact hole cards are needed to score: the river state picks them with
  `CardPicker` (the rank-only `hand` param cannot tell a flush). The bettor is the one other
  player the walk leaves in, else picked under "Which seat bet?" in the answer (a tap on a seat
  opens its sheet), asked only while `bluffsBig` flips the answer. The board uses `exactCards`
  and `CardPicker`.
- Tests: against one fixed range, a stronger hand never needs a larger N (with the player's own
  cards removed from the range, blockers can make a stronger hand need slightly more: A♠K♠ over
  A♠A♥ on a king-high board); a higher `bluffsBig` level never raises N; at a 40% win chance
  (exact N 1.5) a price of 1.6 calls and 1.4 folds.

### Screens and navigation

- Routes: `src/app/outs/_layout.tsx`, `outs/index.tsx` (quick pick), `outs/hand.tsx` (my hand);
  `src/app/table/_layout.tsx`, `table/index.tsx`. URLs `/outs`, `/outs/hand`, `/table` (K1).
- `BottomNav` in `src/ui/AppChrome.tsx` becomes real links with the current tab from the path.
  The second tab is named "Table" (K2, m9).
- Every answer state is reachable by URL (draw id, cards, situation as search params, read
  after the first render), so the layout test can open it.
- One tap on a seat opens that seat's sheet (Silk `Dialog` sheet). The sheet holds "dealer button
  here" and, from piece G, the traits. The mockup reads "Tap a seat to move the dealer button"; the
  sheet is this plan's choice (J9) so one tap has one meaning once traits exist. During the walk the
  highlighted seat is acted on with the three buttons, not by tapping it (J9).
- The rank pad now private to `src/app/(hands)/index.tsx` moves to `src/hands/ui/RankPad.tsx`
  and both screens use it.

## Pieces

Each piece is one PR that passes `yarn check` and the layout test, with unit tests beside the
code. A and C touch no common file and start together. B can run beside C and D.

### Piece A: outs quick pick

`src/decision/` types, `decisionOf`, `ActionChip`, `AnswerPanel`; `src/outs/price.ts`,
`draws.ts`, `decideDraw`; the route `/outs` from the mockup "New: pick the draw, count the pot
in calls", with the one-short and all-in lines derived per draw; `BottomNav` as links with Outs
enabled. The player count is not an input here (open point 7). This piece changes
`e2e/layout.spec.ts` once, to also open every URL in a list kept outside `e2e/`
(`src/testing/layoutUrls.ts`), and adds `/outs?draw=flush` to it. Later pieces add their answer
URLs to that list and do not touch `e2e/`. `PROJECTS.md` bars autoland for a change to `e2e/`,
so **this PR waits for the person.**

### Piece B: outs from my cards

Needs A. `cardNumber`, `exactCards`, `BoardCards`, `CardPicker`, `src/outs/count.ts`, and
`/outs/hand`: pick two hole cards and three or four board cards, enter the price, see the outs
in groups, the multiple needed and a definite answer. Spikes: the price input (two amounts, or
one "pot is N times your call" stepper; it must be quick at the table), the four-card tie case
and the made-hand line from "Outs math".

### Piece C: table and hand state

Needs nothing. `src/table/` and the `TableSession` entity with the tests named above. Types
and table mechanics only: no policy numbers. No screens.

### Piece D: table screen

Needs A and C. `/table` with the Table tab enabled: the oval table, the player's seat, the
dealer button, the seat sheet with "dealer button here", the player-count row
(`src/players/PlayerRow.tsx`, shared with the Hands screens), `RankPad` extracted and used to
pick the hand, "New hand". "When do I play this?" on the Hands screen opens `/table?hand=…`.
Spikes: the dealer-move gesture, and nine seats with 44 px tap targets at 360 px wide. Android
device check.

### Piece E: pre-flop rules and the one-tap answer

Needs D. `src/preflop/`, the three situation buttons, and `AnswerPanel` on `/table`. **This PR
does not autoland: it waits for the person.** Its description lists every rule and policy value
with its source, including the `raises` column, for the owner to read.

### Piece F: live seat walk

Needs E. One seat is highlighted in betting order, with Fold, Check / Call, Bet / Raise (then
small, big or all-in), Rest fold and undo. The answer updates as each seat is entered. The
one-tap buttons stay as the shortcut. Spikes: taps per hand at 9 players, and whether the
shortcut and the walk can share one area of the screen. Android device check.

### Piece G: seat traits

Needs F. `src/opponents/`, traits in the seat sheet, `raises` read by the pre-flop rules, and
the assumed, flip and disabled rows from the mockup "New: a player you have not set". No rule
values. Spike: whether three levels move any rule; if none does, say so in the PR. Android
device check.

### Piece H: facing a bet on the last card

Needs B and G. `src/postflop/`, `bluffsBig`, and the river state on `/table`. **This PR does
not autoland: it waits for the person.** Its description lists the policy constants. Spikes:
the 30% value share against about ten reference boards, and the cost of scoring 990 holdings on
Android (once per deal; each `decide` call reuses the scores).

## Open points for the owner

Each point says what merging this plan decides when you leave it as it is.

1. The pre-flop rule values (piece E) and the range constants (piece H) are opinions. Those two
   PRs wait for the owner, and so does piece A (its change to `e2e/`).
2. The one-tap buttons stay beside the seat walk. Planner's assumption; merging keeps them.
3. A card that makes a pair counts as an out only when it pairs a hole card above the board.
   With it, A♥9♥ on K♥7♥2♣ has 12 outs and needs 3 times; without it, 9 outs and 4 times.
   Merging counts them, as the mockup does.
4. Traits stand in for the profiles, current read and per-action trust of `player-model.md`.
   The last-card range ignores what the bettor did earlier in the hand.
5. The Hands tiers and the table answer can disagree for one hand. Deciding which one changes is
   a later plan.
6. Reading an opponent's draw (`GOALS.md`, goal 2) waits for the defend screen. Since then:
   `after-flop-advice.md` proposes answering it on the Table tab (its open point 1).
7. The outs screens take no player count: the pot already counts everyone who put money in.
   Players still to act behind are not modeled. This departs from "every feature takes the
   player count" (2026-12-09); merging accepts that for outs.
8. Piece H answers a bet on the river, heads-up only. The mockup it comes from shows a flop
   bet, which needs the cards still to come. Merging keeps the river and leaves the flop for
   later. Since then: `after-flop.md` piece C answers a flop or turn bet when the player has a
   draw; a made hand facing one waits for advice from the opponent model.
9. Piece H's range model (value share, bluff pool, weighting) is the planner's way of turning
   "bluffs when betting big" into a number. Merging approves that model; the numbers still wait
   for piece H's PR.
