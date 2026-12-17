# Plan: the table walk after the flop

Status: proposed 2026-12-17, revised the same day after an adversarial review. Merging this file
approves it.

Source: Nathaniel, 2026-12-17, on the Table tab: "is the 'table' tab going to have next round
like flop, turn, river, after? right now it doesn't so it seems done after you finish one round".
On 2026-12-10 he asked that round state record "what each player did at each stage (pre-flop,
flop, turn, river)", and the approved `player-model.md` keeps that as decided. The advisor plan
(`advisor-and-outs.md`) then left the walk after the flop out, and no later plan picked it up.
This plan closes that gap and records how the plans were made to agree ("How the plans were
reconciled", at the end).

Also read: `GOALS.md` ("Show only what changes the decision"), `advisor-and-outs.md` (the answer
shape, the walk before the flop, piece H's river answer), `opponent-model.md` (the after-flop
simulation that later advice comes from), `player-model.md` and `ux-principle.md`.

## What changes for the player

An example first. Nathaniel holds 9♥8♥ on the button at 6 players. He walks the table before the
flop as today: seat 3 raises, seats 4 and 5 fold, he calls, the blinds fold. Today the walk then
stops, and PR 19's River bet switch asks for every card again. With this plan:

1. The street row moves to **Flop**, and the walk goes on in the order of play after the flop:
   seat 3 first. Seat 3 taps **Bet**, then **Big**.
2. It is his turn and he faces a bet, so the answer needs cards: it asks for the three flop cards
   and the suits of his two cards (the ranks and "same suit" are already known). He picks
   K♥7♥2♣. He has a flush draw, so the answer is the one from the Outs tab: call when the pot is
   about 4 times your call, with the pot slider. He calls.
3. **Turn**: seat 3 checks; it is his turn with nothing owed. The app has no answer for betting
   first yet, so it shows the walk buttons and says so in one line. He checks.
4. **River**: seat 3 bets. The walk knows only the two of them are left and who bet, so piece H's
   river answer appears without asking "Only you two left?" or "Which seat bet?".
5. After the river round, or as soon as he folds or one player is left, the walk ends and **New
   hand** is the next step.

Every action of every street he walks is saved with the hand, as `player-model.md` decided, so
later work can read a seat's whole line (the opponent model's "presented hand", learning how a
seat plays after the flop).

## Not in this plan

- Advice from the model after the flop: what to do when nothing is owed (Bet or Check, and how
  much), a made hand facing a bet, a raise faced on the river, the river range from the model,
  ranges narrowed by what each seat did on earlier streets, and bluffing that depends on what the
  bet risks. These need the after-flop tables of `opponent-model.md` piece B (PR 27, waiting for
  the owner) and get their own plan, queued to start once PR 27 merges. Until then those spots
  get no chip (open point 4).
- Side pots and short all-ins (a call with a seat's last chips), as before the flop.
- The defend screen and reading an opponent's draw (`GOALS.md`, goal 2): the model plan above.
- Learning how a seat plays after the flop: the model plan above. `opponent-model.md` piece E
  counts pre-flop actions only.
- One screen that replaces the tabs (idea 10 of `ux-ideas-2026-12-16.md`, still open): the Table
  tab follows one hand, and the Outs tab stays.

## Design

### Hand state on every street: `src/table/`

`HandState` already has the shape `player-model.md` asks for: an ordered list of `SeatAction`
per stage, with `flop`, `turn` and `river` optional. This plan fills them.

- **Kinds stay `fold`, `call`, `raise`.** As before the flop, a check is a `call` of nothing
  more and a bet is the first `raise` of a street. Check and Bet are words, derived from what
  the seat owes; no new kind is stored. A fold is not offered when nothing is owed, as
  `src/table/betting.ts` rules.
- **Sizes after the flop** use the same three buckets as before the flop, picked in the same step
  after Bet or Raise: `small` (up to half the pot), `big` (more), `allIn`. The half-pot line is a
  constant in `src/table/size.ts`. `player-model.md` asks for a coarse size from the first build,
  and its risk-dependent bluffing needs bet against pot. The price the player faces still comes
  from the pot slider (open point 3).
- **The current stage is derived, never stored**: the first stage whose round is not over, or,
  once the walk has ended, the stage where it ended (a hand won on the flop stays on the flop).
  `undo` removes the last action of the latest stage that has one, so undo steps back across a
  street.
- **A round is over** when every seat still in and not all-in has acted since the last raise of
  that street and owes nothing, or when one seat is left. After the flop, a street where nobody
  bets is over once every seat still in and not all-in has checked.
- **Order after the flop** (`order.ts`, `postflopOrder`): the first seat still in after the
  dealer acts first. With two players that is the big blind, since the dealer is the small
  blind; the dealer acts last. Tests hold the order at 2, 3 and 9 players as fixtures, as
  `preflopOrder` does.
- **All-in.** An all-in seat has no more turns. A seat that faces an all-in still gets its turn
  to call or fold, even heads-up. Once a round is over and fewer than two seats still in can act,
  no more rounds are played.
- **The walk ends** (`walkOver(hand, table)`) when one seat is left, the river round is over, no
  more rounds can be played, or the player (seat 0) has folded or is all-in: from then nothing
  the walk records changes a decision of theirs (open point 5).
- **Functions, per street.** `seatsIn` covers the whole hand. `nextToAct`, `latestActions`,
  `lastRaise`, `canCheck` and `checkSeat` read the current street. `restFold` stops at the end of
  the current street: each seat before the player folds, or checks when it owes nothing, and with
  the player folded it never runs into the next street. `situationOf` and the pre-flop answer
  read `preflop` only, forecast with a pre-flop-only `restFold`, and return `undefined` once the
  flop has begun.
- **Piece A changes no screen.** It adds the street-aware functions beside today's, which keep
  their pre-flop meaning so the walk on screen and `PokerTable` behave as now. Piece B moves the
  screen to the new ones and removes the old ones it no longer uses.
- **Raise amounts.** `opponent-model.md` piece D records pre-flop raise amounts in blinds and
  moves the walk's pre-flop turns to `src/table/betting.ts`. Those amounts and rules cover
  pre-flop only; after the flop the walk keeps the buckets above until the model plan says
  otherwise. Whichever of the two pieces lands second keeps the other's fields as they are.
- **Saved hands**: `TableSession` replays every stage in order on load; a stage with actions
  before the earlier round is over gives a new hand, as an out-of-order pre-flop action does
  today. Hands saved before this plan (pre-flop only) load unchanged.

### Cards and page params

Actions are saved on the device; cards and prices are page params, as today. Each param belongs
to one thing, and a change to that thing clears it, wherever the change comes from (a tap, an
undo, a moved dealer button, a player count changed on the Hands tab, a reload):

| Params                     | Belong to          | Cleared or trimmed when                                                                     |
| -------------------------- | ------------------ | ------------------------------------------------------------------------------------------- |
| `hand`, `hole`             | the player's cards | New hand; `hole` also when the player changes any part of `hand` (a rank, same suit or not) |
| `board`                    | the street         | Trimmed to the street's length whenever the street changes (pre-flop: none)                 |
| `street`                   | an unwalked hand   | New hand, and the first seat entered                                                        |
| `pot`, `twoLeft`, `bettor` | one turn           | Every act, undo and street change, and New hand                                             |

- **The street** of a walked hand is the walk's current stage; of an unwalked hand, the `street`
  param. Once the walk ends it stays on the street where it ended, and nothing more is asked.
  The screen derives the trims above from the street on every render, so no path can skip them.
- Before the flop the player picks ranks with `RankPad`, as today (`hand`).
- Board cards and suits are asked for in the answer area when the player's turn needs them (a bet
  to price); before that the board slots can be filled with a tap. At the first such turn the
  player picks the suits of their cards: the ranks and "same suit or not" are fixed from `hand`.
  From then on the exact cards are in `hole` and `hand` is derived from them.
- A board shorter than its street is asked for again when a turn needs it; after an Android
  restart, which keeps the actions and drops the params, this is what happens.
- "New hand" also moves the dealer button, as today.

### The street row

- A row reading Pre-flop, Flop, Turn, River sits above the answer, with the current street
  highlighted. It replaces PR 19's "Before the flop / River bet" switch.
- In a walked hand (any seat entered) the walk moves the row and the row cannot be tapped.
- In a hand with no walk (nothing entered, or the one-tap buttons used before the flop) the row
  is the one way to change the street, kept in PR 19's `street` param: Flop and Turn show the
  board picker, the player's cards and the outs answer with the pot slider (piece C); River shows
  PR 19's flow, which asks "Only you two left?" and "Which seat bet?". No walk buttons show on a
  street reached this way. Tapping Pre-flop returns to the one-tap answer.

### Answers on each street

Each answer keeps the one shape of `src/decision/`: one chip, one line that would change it,
numbers one tap away.

| The player's turn | Facing a bet                                                                                | Nothing owed      |
| ----------------- | ------------------------------------------------------------------------------------------- | ----------------- |
| Pre-flop          | As today (`src/preflop/`)                                                                   | As today          |
| Flop, turn        | A draw: the outs answer (piece C). Otherwise no chip, one line                              | No chip, one line |
| River             | A bet: piece H's answer, heads-up and bettor read from the walk. A raise: no chip, one line | No chip, one line |

- "One line" names what is missing, as PR 19's note does for three players: for example "No
  advice yet for betting first". It tells the player the app has not missed their turn.
- **A draw** means the player's outs include a straight or a flush group (`GOALS.md`, goal 2).
  `outsOf` (`src/outs/count.ts`) calls every hand below a straight "drawing", so a pair, two pair
  or three of a kind without such a group gets no chip: its outs price ignores that it may already
  be winning. With such a group, all its outs count, as on `/outs/hand`.
- **River from the walk.** The bettor is the seat whose bet the player faces on the river.
  Heads-up is known from who is still in. With three or more in, piece H's rule stands: no chip,
  one line.
- **Flop and turn with a draw (piece C).** The answer is `/outs/hand`'s: outs in groups from
  `outsOf(hole, board)`, the pot slider, the street from the walk. The pot counts everything the
  player can win, as on `/outs/hand`.
- **Both cards at one price.** On the flop, when after the player's call at most one seat still in
  has chips behind, no later bet can come, so the call sees the turn and the river: the answer uses
  `allInExact` (`src/outs/draws.ts`; 12 outs need 1.22 instead of 2.92). Example: seat 3 all-in,
  seat 4 calls with chips left, the player calls: seat 4 can still bet the turn, so the one-card
  price stands. `DrawInput` gains a field for this; piece C names it.

## Pieces

Each piece is one PR that passes `yarn check` and the layout test, with unit tests beside the
code. Pieces A, B and C run in that order.

### Piece A: hand state on every street

Needs nothing. `src/table/hand.ts`, `order.ts` (`postflopOrder`), `size.ts` (the half-pot line)
and `TableSession`'s load check, as "Hand state on every street" says. No screen changes. Tests:
a hand walked to the end at 2, 3 and 9 players; check, check, bet, fold, call; a check-raise;
undo across the flop; heads-up, an all-in on the flop keeps the other seat's turn and ends the
walk after its call; three-way, an all-in and a call with chips left plays the turn; the walk
ends when the player folds; `restFold` stops at the street's end; a saved hand reloaded mid-turn;
a hand saved before this piece loading unchanged; `situationOf` undefined on the flop and
unchanged before it.

### Piece B: the walk on screen through the river

Needs A, and PR 19 merged (it reworks that PR's switch). Takes over queue item 20 (one source for
the player's cards). The street row as above; the board and suit pickers; the walk buttons worded
Check or Bet when nothing is owed, then the size step; "Rest fold" or "Rest check" by what it will
do; the walk ending into New hand; the params following the walk; the river answer reading
heads-up and the bettor from the walk; the no-answer line. Layout URLs for the streets reached by
the row (they are page params); walked states are covered by component tests, since they live in
device storage and seeding it would change `e2e/`. Spikes: taps per hand at 9 players with two
seats seeing the river; whether the row, the walk and the answer fit at 360 px without scrolling
past the answer. Android device check (new pickers and the walk).

### Piece C: the outs answer on the flop and turn

Needs B, and queue item 19 (the pot price, its factor, slider and words moved into a neutral
module; outs counting and `decideDraw` stay in `src/outs/`). The flop and turn answer for a draw,
as above, in a walked hand and on a street reached by the row. Tests: A♥9♥ on K♥7♥2♣ facing a bet
calls at a pot of 3 times the call and folds at 2.5 (12 outs; exact 2.92); the same hand, heads-up
facing an all-in on the flop, calls at 1.3 (exact 1.22); three-way with a caller who has chips
behind, the one-card price stands; A♠K♠ on K♥7♥2♣ (top pair, no straight or flush outs) shows no
chip; a made straight shows no chip.

## Open points for the owner

Each point says what merging this plan decides when you leave it as it is.

1. **Suits when they are needed.** Before the flop you pick ranks only, as today; suits and board
   cards are asked at your first turn that needs them. The other way, exact cards from the start,
   costs two taps more on every hand, including the ones you fold. Merging asks when needed.
2. **The street row has two modes.** While you walk a hand, the walk moves it. When you skip the
   walk (one-tap buttons, or nothing entered), you tap Flop, Turn or River to get that street's
   answer, as the River bet switch does today. Merging keeps both.
3. **Bet sizes are coarse.** Others' bets after the flop are Small (up to half the pot), Big or
   All-in, the same step as before the flop. The price you face still comes from the pot slider.
   The other way, exact amounts, would let the app fill the slider but costs a number per bet.
   Merging keeps the buckets and the slider.
4. **Spots with no answer yet** (betting first after the flop; a pair or better facing a bet on
   the flop or turn; a raise on the river) show no chip and one line until the model plan answers
   them. Merging accepts that.
5. **The walk stops when you fold.** Recording the rest of the hand would teach the app how seats
   play, but costs taps for no decision of yours this hand. Merging stops; the model plan can ask
   for the rest when it learns from it.

## How the plans were reconciled

Each conflict, the source of each side, and the resolution. "His words" means Nathaniel's own
message; "Claude" means a planner's or reviewer's proposal that was recorded in a plan.

| Conflict                            | One side                                                                                                                                                                            | Other side                                                                                                                               | Resolution                                                                                                                |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Is there a walk after the flop?     | His words, 2026-12-10: record what each player did at each stage, pre-flop to river (`player-model.md`, decided)                                                                    | Claude: review finding K4 offered "pre-flop only" as one of two fixes, and review B5 suggested it to save taps; the advisor plan took it | His words. This plan; `advisor-and-outs.md` now points here                                                               |
| How seats are entered               | Claude: `player-model.md` working design, "tap only players who call or raise; untouched players fold when the stage advances"                                                      | His choice, 2026-12-16: live entry, one seat at a time in betting order (mockup Choice-Live)                                             | His choice. `player-model.md` marks the working-design line superseded                                                    |
| The answer's headline               | His words, 2026-12-16: Play/Mid/Junk label plus both numbers (`player-model.md`)                                                                                                    | His acceptance later the same day: one chip and one line, which "supersedes" the label on answer screens (`ux-principle.md`)             | The later decision. `player-model.md` now says so; project memory corrected                                               |
| Does the Table tab follow the hand? | Claude: the advisor plan listed "a single hand-following screen" as out of scope                                                                                                    | His question of 2026-12-17 expects the Table tab to go on to the flop, turn and river                                                    | The Table tab follows one hand through the river. Whether one screen replaces the tabs (ux-ideas idea 10) stays open      |
| A bet on the flop                   | Claude's mockup "New: a player you have not set" (drawn 2026-12-16 for his decision that unset players explain themselves) shows a flop bet; queue item 19 names a "flop-bet piece" | Claude: advisor plan open point 8 kept the river only; no plan had a flop piece                                                          | Piece C answers flop and turn bets for straight and flush draws; other hands go to the model plan                         |
| River: who is left, who bet         | Advisor plan piece H: "from the walk when it has the stages"                                                                                                                        | PR 19 asks "Only you two left?" because the walk stops before the flop                                                                   | Piece B reads both from the walk; the questions stay for a hand that is not walked                                        |
| The player's cards in two params    | Staff review of PR 19 (queue item 20)                                                                                                                                               |                                                                                                                                          | Piece B makes `hole` the source from the first turn that needs suits                                                      |
| Bet sizes after the flop            | His intent, 2026-12-16: bluffing depends on what the bet risks (`player-model.md`, additions); the working design records a coarse size from the first build                        | An earlier draft of this plan recorded no size, to save a tap                                                                            | Coarse buckets, in the step the walk already has                                                                          |
| Where after-flop work goes          | `opponent-model.md` sends the river range, presented hand and risk-based bluffing to "the after-flop plan", which "needs the seat walk after the flop, which does not exist yet"    | No such plan existed                                                                                                                     | The walk is this plan; advice from the model is its follow-up plan, queued after PR 27                                    |
| Two copies of the advisor plan      | Project files `plans/advisor-and-outs.md` (factor order from the 2026-12-16 draft)                                                                                                  | `docs/plans/advisor-and-outs.md` (updated by PR 16)                                                                                      | The repo's copy; the project-file copy is marked stale                                                                    |
| Where approved plans live           | `docs/plans/README.md`: an approved plan is in this folder                                                                                                                          | `player-model.md` and `ux-principle.md`, approved by him 2026-12-16, lived only in the project files                                     | Both moved here, with superseded lines marked; `player-model.md`'s unapproved additions say merging does not approve them |
