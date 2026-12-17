# Plan: the table walk after the flop

Status: proposed 2026-12-17. Merging this file approves it.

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

1. The street row moves to **Flop**. The answer area asks for the three flop cards and the suits
   of his two cards (the ranks and "same suit" are already known). He picks K♥7♥2♣.
2. The walk goes on in the order of play after the flop: seat 3 first. Seat 3 taps **Bet**. It
   is his turn: he faces a bet with a flush draw, so the answer is the outs answer he knows from
   the Outs tab, "Call when the pot is at least 4 times your call", with the pot slider. He
   calls.
3. **Turn**: one card. Seat 3 checks; it is his turn with nothing to call. The app has no answer
   for betting first yet, so it shows the buttons and says so in one line. He checks.
4. **River**: one card. Seat 3 bets. The walk knows only the two of them are left and who bet, so
   piece H's river answer appears without asking "Only you two left?" or "Which seat bet?".
5. After the river round, or as soon as one player is left, the walk is replaced by **Next
   hand**, which moves the dealer button and clears the cards.

Every action on every street is saved with the hand, as `player-model.md` decided, so later
pieces can read a seat's whole line (the opponent model's "presented hand", learning how a seat
plays after the flop).

## Not in this plan

- Advice from the model after the flop: what to do when nothing is owed (Bet or Check, and how
  much), a made hand facing a bet on the flop or turn, the river range from the model, ranges
  narrowed by what each seat did on earlier streets, and bluffing that depends on what the bet
  risks. These need the after-flop tables of `opponent-model.md` piece B (PR 27, waiting for the
  owner) and get their own plan, queued to start once piece B merges. Until then those spots get
  no chip (open point 4).
- Bet sizes after the flop, except all-in (open point 3).
- Side pots and short all-ins, as before the flop.
- The defend screen and reading an opponent's draw (`GOALS.md`, goal 2): the model plan above.
- Learning how a seat plays after the flop: the model plan above. `opponent-model.md` piece E
  counts pre-flop actions only.

## Design

### Hand state on every street: `src/table/`

`HandState` already has the shape `player-model.md` asks for: an ordered list of `SeatAction`
per stage, with `flop`, `turn` and `river` optional. This plan fills them.

- **Kinds stay `fold`, `call`, `raise`.** As before the flop, a check is a `call` of nothing
  more and a bet is the first `raise` of a street. Check and Bet are words, derived from what
  the seat owes; no new kind is stored.
- **The current stage is derived, never stored**: the first stage whose round is not over.
  `act` appends to it, `undo` removes the last action of the latest stage that has one, so undo
  steps back across a street.
- **A round is over** when every seat still in, and not all-in, has acted since the last raise
  of that street and owes nothing; or when one seat is left. After the flop, a street where
  nobody bets is over once every seat still in and not all-in has checked.
- **Order after the flop** (`order.ts`, `postflopOrder`): the first seat still in after the
  dealer acts first. With two players that is the big blind, since the dealer is the small
  blind; the dealer acts last. Tests hold the order at 2, 3 and 9 players as fixtures, as
  `preflopOrder` does.
- **All-in.** An all-in seat has no more turns. A seat that faces an all-in still gets its
  turn to call or fold, even heads-up. Only once a round is over and fewer than two seats can
  still act are no more rounds played: the cards still come, with no walk. Test: heads-up, an
  all-in on the flop leaves the other seat's turn, and the hand ends after it calls.
- **The hand is over** when one seat is left, the river round is over, or no more rounds can be
  played. `handOver(hand, table)` says so; `nextToAct` returns `undefined`.
- `restFold` works on the current street: each seat before the player folds, or checks when it
  owes nothing. Its button names what it will do ("Rest fold", "Rest check").
- `situationOf` and the pre-flop answer read `preflop` only and return `undefined` once the flop
  has begun.
- **Sizes after the flop**: a raise is either all-in or has no size. The size buckets and
  `opponent-model.md` piece D's raise amounts in blinds belong to pre-flop raises. Whichever of
  this plan's piece A and that piece D lands second builds on the other's shape.
- **Saved hands**: `TableSession` replays every stage in order on load; a stage with actions
  before the earlier round is over gives a new hand, as an out-of-order pre-flop action does
  today. Hands saved before this plan (pre-flop only) load unchanged.

### Cards: one source

Today the screen has two homes for the player's cards: the rank-only `hand` param before the
flop and the exact `hole` param on the river (queue item 20). This plan makes `hole` the source
once suits are known:

- Before the flop the player picks ranks with `RankPad`, as today (`hand`).
- When the flop begins, the answer area asks for the three flop cards and, unless they are
  already known, the suits of the player's cards. The ranks and "same suit or not" are fixed
  from `hand`; only the suits are picked. From then on `hand` is derived from `hole`.
- The turn and the river ask for one card each. Cards travel in `hole` and `board`
  (`exactCards`), whose one validation rule still applies.
- The walk buttons work without cards. An answer that needs cards asks for them in its place.
- "New hand" and "Next hand" clear `hand`, `hole` and `board` together. Moving the dealer
  button by hand or a change of player count clears the actions, as today, and also `board`,
  since the walk is back before the flop; the player's cards stay, as they do today because
  they were dealt all the same.

### The street row

- A row reading Pre-flop, Flop, Turn, River sits above the answer, with the current street
  highlighted. The walk moves it.
- It replaces PR 19's "Before the flop / River bet" switch. Tapping a later street jumps there
  for this hand without walking it, as the one-tap buttons skip the walk before the flop: the
  river answer then asks "Only you two left?" and "Which seat bet?" as PR 19 does. Tapping back to
  the walk's street returns to it.

### Answers on each street

Each answer keeps the one shape of `src/decision/`: one chip, one line that would change it,
numbers one tap away.

| Street     | The player's turn, facing a bet                                      | The player's turn, nothing owed |
| ---------- | -------------------------------------------------------------------- | ------------------------------- |
| Pre-flop   | As today (`src/preflop/`)                                            | As today                        |
| Flop, turn | With a draw: the outs answer (piece C). Otherwise: no chip, one line | No chip, one line               |
| River      | Piece H's answer, heads-up and bettor read from the walk             | No chip, one line               |

- "One line" names what is missing, as PR 19's note does for three players: for example "No
  advice yet for betting first". It is not filler: it tells the player the app has not missed
  their turn.
- **River from the walk.** The bettor is the seat whose bet or raise the player faces on the
  river. Heads-up is known from who is still in. With three or more in, piece H's rule stands:
  no chip, one line.
- **Flop and turn with a draw (piece C).** The answer is `/outs/hand`'s: outs in groups from
  `outsOf(hole, board)`, the pot slider, and "Call when the pot is at least N times your call",
  with the street from the board length. The pot counts everything the player can win, as on
  `/outs/hand`. When the bet the player faces is all-in on the flop and nobody acts after the
  player, both cards are coming with no further bet, so the all-in multiple of `src/outs/` is used
  (12 outs: 1.3 instead of 3).

## Pieces

Each piece is one PR that passes `yarn check` and the layout test, with unit tests beside the
code. Pieces A, B and C run in that order.

### Piece A: hand state on every street

Needs nothing. `src/table/hand.ts`, `order.ts` (`postflopOrder`) and `TableSession`'s load
check, as "Hand state on every street" says. No screen changes. Tests: a hand walked to the
end at 2, 3 and 9 players; check, check, bet, fold, call; a check-raise; undo across the flop;
an all-in before the flop heads-up ending the walk; a saved hand reloaded mid-turn; a hand saved
before this piece loading unchanged; `situationOf` undefined on the flop.

### Piece B: the walk on screen through the river

Needs A, and PR 19 merged (it reworks that PR's switch). Takes over queue item 20 (one source
for the player's cards). The street row; the board and suit pickers at each street; the walk
buttons worded Check or Bet when nothing is owed, as the big blind's Check is today; after Bet or Raise
only an all-in choice; "Rest fold" or "Rest check"; "Next hand" when the hand is over; the river
answer reading heads-up and the bettor from the walk; the no-answer line. Layout URLs for the
flop, the turn, the river and a finished hand. Spikes: taps per hand at 9 players with two
seats seeing the river; whether the street row, the walk and the answer fit at 360 px without
scrolling past the answer. Android device check (new gestures and pickers).

### Piece C: the outs answer on the flop and turn

Needs B, and queue item 19 (the pot price moved into a neutral module, so this third user does
not import from `src/outs/`). The flop and turn answer for a draw, as above. Tests: A♥9♥ on
K♥7♥2♣ facing a bet calls at a pot of 3 times the call and folds at 2.5 (12 outs; exact 2.92);
the same hand facing an all-in on the flop with nobody behind calls at 1.3; 9♠9♦ on K♥7♥2♣ (2
outs) folds at 20; a made straight shows no chip.

## Open points for the owner

Each point says what merging this plan decides when you leave it as it is.

1. **Suits are picked at the flop.** Before the flop you pick ranks only, as today; the suits
   are asked with the flop cards. The other way, picking exact cards from the start, costs two
   taps more before the flop on hands you fold. Merging picks suits at the flop.
2. **The street row keeps a shortcut.** Tapping River jumps there without walking the hand, as
   the River bet switch does today. Merging keeps it.
3. **No bet sizes after the flop**, except all-in. The size you face is the pot slider at your
   turn, as on the Outs tab. The other way: every bet entered as a share of the pot, so the app
   tracks the pot and fills the slider for you, at one more tap per bet. Merging keeps the
   slider.
4. **Spots with no answer yet** (betting first after the flop; a made hand facing a bet on the
   flop or turn) show no chip and one line until the model plan answers them. Merging accepts
   that the walk records those streets before the app advises on them.

## How the plans were reconciled

Each conflict, the source of each side, and the resolution. "His words" means Nathaniel's own
message; "Claude" means a planner's or reviewer's proposal that was recorded in a plan.

| Conflict                         | One side                                                                                                                                                                         | Other side                                                                                                                               | Resolution                                                                                            |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Is there a walk after the flop?  | His words, 2026-12-10: record what each player did at each stage, pre-flop to river (`player-model.md`, decided)                                                                 | Claude: review finding K4 offered "pre-flop only" as one of two fixes, and review B5 suggested it to save taps; the advisor plan took it | His words. This plan; `advisor-and-outs.md` now points here                                           |
| How seats are entered            | Claude: `player-model.md` working design, "tap only players who call or raise; untouched players fold when the stage advances"                                                   | His choice, 2026-12-16: live entry, one seat at a time in betting order (mockup Choice-Live)                                             | His choice. `player-model.md` marks the working-design line superseded                                |
| The answer's headline            | His words, 2026-12-16: Play/Mid/Junk label plus both numbers (`player-model.md`)                                                                                                 | His acceptance later the same day: one chip and one line, which "supersedes" the label on answer screens (`ux-principle.md`)             | The later decision. `player-model.md` now says so; project memory corrected                           |
| One screen that follows a hand   | Claude: `ux-principle.md` listed it as still open; the advisor plan put it out of scope                                                                                          | His question of 2026-12-17 expects the Table tab to go on to the flop, turn and river                                                    | The Table tab follows the hand (this plan)                                                            |
| A bet on the flop                | Claude's mockup "New: a player you have not set" (design approved by him 2026-12-09) shows a flop bet; queue item 19 names a "flop-bet piece"                                    | Claude: advisor plan open point 8 kept the river only; no plan had a flop piece                                                          | Piece C answers flop and turn bets for draws; made hands go to the model plan                         |
| River: who is left, who bet      | Advisor plan piece H: "from the walk when it has the stages"                                                                                                                     | PR 19 asks "Only you two left?" because the walk stops before the flop                                                                   | Piece B reads both from the walk; the questions stay for the shortcut                                 |
| The player's cards in two params | Staff review of PR 19 (queue item 20)                                                                                                                                            |                                                                                                                                          | Piece B makes `hole` the source from the flop on                                                      |
| Where after-flop work goes       | `opponent-model.md` sends the river range, presented hand and risk-based bluffing to "the after-flop plan", which "needs the seat walk after the flop, which does not exist yet" | No such plan existed                                                                                                                     | The walk is this plan; advice from the model is its follow-up plan, queued after piece B of the model |
| Two copies of the advisor plan   | Project files `plans/advisor-and-outs.md` (factor order from the 2026-12-16 draft)                                                                                               | `docs/plans/advisor-and-outs.md` (updated by PR 16)                                                                                      | The repo's copy; the project-file copy is marked stale                                                |
| Where approved plans live        | `docs/plans/README.md`: an approved plan is in this folder                                                                                                                       | `player-model.md` and `ux-principle.md`, approved by him 2026-12-16, lived only in the project files                                     | Both moved here, with superseded lines marked                                                         |
