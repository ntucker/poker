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
stops, and the River bet switch (PR 19) asks for every card again. With this plan:

1. The street row moves to **Flop**, and the walk goes on in the order of play after the flop:
   seat 3 first. Seat 3 taps **Bet**, then **Small**.
2. It is his turn and he faces a bet, so the answer needs cards: it asks for the three flop cards
   and the suits of his two cards (the ranks and "same suit" are already known). He picks
   K♥7♥2♣. He has a flush draw, so the answer is the one from the Outs tab: call when the pot is
   about 4 times your call, with the pot slider (a Small bet means the price is at least 3). He
   calls.
3. **Turn**: seat 3 checks; it is his turn with nothing owed. The app has no answer for betting
   first yet, so it shows the walk buttons and says so in one line. He checks.
4. **River**: seat 3 bets Big. The walk knows only the two of them are left and who bet, so
   piece H's river answer appears without asking "Only you two left?" or "Which seat bet?".
5. After the river round, or as soon as one player is left, the walk ends and **New hand** is
   the next step. If he folds earlier, the walk goes on recording the others, with no answers,
   until he taps New hand.

Every action of every street he walks is saved with the hand, as `player-model.md` decided, so
later work can read each seat's line in the current hand (the opponent model's "presented
hand"). The device keeps only the current hand; a store of past hands is the model plan's
decision.

## Not in this plan

- Advice from the model after the flop: what to do when nothing is owed (Bet or Check, and how
  much), a made hand facing a bet, a raise faced on the river, the river range from the model,
  ranges narrowed by what each seat did on earlier streets, and bluffing that depends on what the
  bet risks. These need the after-flop tables of `opponent-model.md` piece B (PR 27) and are
  planned in `after-flop-advice.md`, heads-up first. Until then those spots get no chip (open
  point 4).
- Pricing side pots. A short all-in is recorded (Call all-in), but the pots it splits are not
  priced.
- The defend screen and reading an opponent's draw (`GOALS.md`, goal 2): `after-flop-advice.md` proposes answering reading a draw on the Table tab (its open point 1); the defend screen stays deferred.
- Learning how a seat plays after the flop: `after-flop-advice.md` piece E. `opponent-model.md`
  piece E counts pre-flop actions only.
- One screen that replaces the tabs (idea 10 of `ux-ideas-2026-12-16.md`, still open): the Table
  tab follows one hand, and the Outs tab stays.

## Design

### Hand state on every street: `src/table/`

`HandState` already has the shape `player-model.md` asks for: an ordered list of `SeatAction`
per stage, with `flop`, `turn` and `river` optional. This plan fills them.

- **Kinds stay `fold`, `call`, `raise`.** As before the flop, a check is a `call` of nothing
  more and a bet is the first `raise` of a street. Check and Bet are words, derived from what
  the seat owes; no new kind is stored.
- **The walk records what happened; replay decides which moves it offers.** The same rules serve
  the buttons and the load check, with one exception. A fold is not offered when nothing is
  owed, as `src/table/betting.ts` rules, but replay accepts one: today's walk offers Fold to a big
  blind who could check, and those saved hands must still load. Raise is not offered when every
  other seat still in is all-in. Without amounts the log cannot tell whether an all-in raise
  was big enough to reopen the betting (A opens to 10, B is all-in for 15, C calls: A may not
  re-raise; all-in for 20, A may), so after an all-in raise the walk still offers Raise and
  trusts the player, who saw the chips. A call that puts a seat all-in, for the full amount or
  less, is entered with **Call all-in**, a button beside Call whenever the seat owes something;
  it is stored as a `call` marked `allIn`. That seat has no more turns, so once fewer than two
  seats can act, betting ends. The side pots a short call makes are not priced (Not in this
  plan).
- **Sizes after the flop.** A bet (the first raise of a street) uses the same three buckets as
  before the flop, picked in the same step: `small` (at most half the pot before it), `big`
  (more), `allIn`. The half-pot line is a constant in `src/table/size.ts`. A raise over a bet
  records only whether it is all-in. An All-in bet records no size; on the river, where piece H
  needs a big bet, the answer asks "More than half the pot?" once when the player faces one, and
  No gives no chip and saves no habit
  (`after-flop-advice.md` proposes asking it only when the answer changes the action). `player-model.md` asks for a coarse size from the first
  build, and its risk-dependent bluffing needs bet against pot. The price the player faces still
  comes from the pot slider (open point 3).
- **The current stage is derived, never stored**: the first stage whose round is not over, or,
  once the walk has ended, the stage where it ended (a hand won on the flop stays on the flop).
  `undo` removes the last action of the latest stage that has one, so undo steps back across a
  street.
- **A round is over** when one seat is left; or when every seat still in and not all-in has acted
  since the last raise of that street and owes nothing; or when fewer than two seats can still bet
  and every seat that owes a call has called or folded, with no check asked of anyone (a heads-up
  small blind who calls all-in for exactly the big blind runs the board out, while a lone seat that
  still owes a call gets that turn). Otherwise, after the flop, a street where nobody bets is
  over once every seat still in and not all-in has checked.
- **Order after the flop** (`order.ts`, `postflopOrder`): the first seat still in after the
  dealer acts first. With two players that is the big blind, since the dealer is the small
  blind; the dealer acts last. Tests hold the order at 2, 3 and 9 players as fixtures, as
  `preflopOrder` does.
- **All-in.** An all-in seat has no more turns. A seat that faces an all-in still gets its turn
  to call or fold, even heads-up. Once a round is over and fewer than two seats still in can act,
  no more rounds are played.
- **The walk ends** (`walkOver(hand, table)`) when one seat is left, the river round is over, or
  no more rounds can be played. When the player (seat 0) has folded or is all-in the walk goes on,
  since `player-model.md` records what every seat did at every stage; it shows no answers then, and
  New hand stays one tap away. Replay accepts any log that follows the betting order, such as one
  today's walk saves (four seats: seat 3 calls, the player folds, the small blind calls, the big
  blind checks).
- **A move belongs to the turn it was tapped on.** `TableSession` keeps the saved hand's number
  and a revision that goes up on every change (an act, an undo, a Rest, New hand). Each move,
  size and Rest submission carries both, as they were when the buttons were drawn, and the
  session refuses one that no longer matches at the write. Without this a second tap on the
  check that closes the pre-flop round, heads-up, would land as the big blind's first check on
  the flop; and after an undo and a different bet, a late tap would land on the new line at the
  same count of actions.
- **Functions, per street.** `seatsIn`, folded and all-in status cover the whole hand.
  `nextToAct`, `latestActions`, `lastRaise`, `canCheck` and `checkSeat` read the current
  street. `restFold` stops at the end of the current street: each seat it covers folds, or checks
  when it owes nothing. While the player is still in, it covers the seats before the player. Once
  the player has folded or is all-in, it covers every seat still to act on this street, and it
  ends the hand if only one seat is left. `situationOf` and the pre-flop answer read `preflop`
  only, forecast with a pre-flop-only `restFold`, and return `undefined` once the flop has begun.
- **Piece A changes no screen.** It adds the street-aware functions beside today's, which keep
  their pre-flop meaning so the walk on screen and `PokerTable` behave as now. It also keeps today's
  save format and load check, so everything today's walk writes (a free fold, a Raise against an
  all-in) reloads as it does today; the format version, the stricter replay and the legacy rule
  below arrive with piece B, together with the buttons that follow them. Piece B moves the screen to
  the new ones and removes the old ones it no longer uses. The word shown for a seat's action
  (Check, Bet, Call, Raise) comes from the replay at the time of that action, so after A and B check
  and C bets, A and B still read "Check"; a seat that folded before the flop still reads folded on
  the flop.
- **Raise amounts.** `opponent-model.md` piece D records pre-flop raise amounts in blinds and
  moves the walk's pre-flop turns to `src/table/betting.ts`. Those amounts and rules cover
  pre-flop only; after the flop the walk keeps the buckets above until the model plan says
  otherwise. Whichever of the two pieces lands second keeps the other's fields as they are, and
  adds the test that a log with amounts before the flop and buckets after it replays.
- **Saved hands**: `TableSession` replays every stage in order on load; a log that does not replay
  (a stage with actions before the earlier round is over, a move the rules refuse) gives a new hand,
  as an out-of-order pre-flop action does today. From piece B, saves carry a format version. Hands
  saved without one (pre-flop only, by today's walk or by piece A) replay with today's pre-flop
  rules, so every log today's walk accepted loads. If the new rules refuse one (heads-up, seat 0
  all-in and seat 1 tapping Raise, which today's walk allows), the hand loads as ended: its actions
  show, with no walk buttons or answers, and New hand is the next step. It is never reset, and never
  turned into a hand the walk goes on with.

### Cards and page params

Actions are saved on the device; cards and prices are page params, as today. Each param belongs
to one thing, and a change to that thing clears it, wherever the change comes from (a tap, an
undo, a moved dealer button, a player count changed on the Hands tab, a reload):

| Params                     | Belong to          | Cleared or trimmed when                                                                         |
| -------------------------- | ------------------ | ----------------------------------------------------------------------------------------------- |
| `hand`, `hole`             | the player's cards | A new hand id (New hand, a moved button, a new player count); `hole` also when `hand` changes   |
| `board`                    | the street         | Trimmed to the street's length whenever the street changes (pre-flop: none)                     |
| `street`                   | an unwalked hand   | New hand, and the first seat entered                                                            |
| `pot`, `twoLeft`, `bettor` | one turn           | Every act, undo and street change, and New hand                                                 |
| `walk`                     | the saved hand     | Written on every page: the hand's id and revision (else `hand` drops at the first seat entered) |

- **The street** of a walked hand is the walk's current stage; of an unwalked hand, the `street`
  param. Once the walk ends it stays on the street where it ended, and nothing more is asked.
  The screen derives the trims above from the street on every render, so no path can skip them.
- **An old link.** `TableSession` gives each hand a random id, never reused (New hand, a moved
  dealer button and a player count change start a new one), so a link from another device or from
  before the app's data was cleared never names this device's hand. Walked links are meant for
  this device only. Once the saved table is ready, a link's cards and board are dropped when it
  names another hand (except a link from another device or another series, before a seat is
  entered: see the next point), and its price (`pot`, `twoLeft`, `bettor`) also when its revision does not
  match. So a flop link from an earlier hand cannot price this one, a price from before an undo
  cannot price the new line, and moving to the next street keeps the player's cards.
- **A link without `walk`** is an unwalked hand, valid while the saved hand has no seat actions.
  So is a link whose `walk` names a hand from another series of ids (another device, or this one
  before its data was cleared), such as a copied pre-flop link (Nathaniel's choice, 2026-12-18):
  it names nothing here. Once a walked hand is saved, the walk wins: a bare launch (no params)
  resumes it and asks for its cards in place, and a link without `walk` that names a street,
  cards or a price is dropped like an old link, so it cannot lend them to the walk. New hand frees the row again.
- Before the flop the player picks ranks with `RankPad`, as today (`hand`).
- Board cards and suits are asked for in the answer area when the player's turn needs them (a bet
  to price); before that the board slots can be filled with a tap. At the first such turn the
  player picks the suits of their cards: the ranks and "same suit or not" are fixed from `hand`.
  From then on the exact cards are in `hole` and `hand` is derived from them.
- A board shorter than its street is asked for again when a turn needs it. After an Android
  restart, which keeps the actions and drops every param, the answer area asks for the exact hole
  cards and the board in place (validated together, as `exactCards` does), with no Undo or New
  hand needed.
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
- Until piece C gives the flop and turn an answer, those streets ask for no cards, whether reached
  by the row or by a bet in the walk: they show the board slots and one line. Cards that change
  nothing would break "show only what changes the decision". Piece C adds the asks with the answer.
- New hand sits below the row, to leave room at 360 px: in the walk's bottom row while the walk
  goes on, as the only button once it ends, and under the answer on a street picked from the row.

### Answers on each street

Each answer keeps the one shape of `src/decision/`: one chip, one line that would change it,
numbers one tap away.

| The player's turn | Facing a bet                                                                                               | Nothing owed      |
| ----------------- | ---------------------------------------------------------------------------------------------------------- | ----------------- |
| Pre-flop          | As today (`src/preflop/`)                                                                                  | As today          |
| Flop, turn        | A draw: the outs answer (piece C). Otherwise no chip, one line                                             | No chip, one line |
| River             | A Big bet, or an All-in said to be over half the pot: piece H's answer (see below). Else no chip, one line | No chip, one line |

- "One line" names what is missing, as PR 19's note does for three players: for example "No
  advice yet for betting first". It tells the player the app has not missed their turn.
- **A draw** means the player has no pair of their own yet (no pocket pair, and no hole card
  pairing the board) and their outs include a straight or a flush group (`GOALS.md`, goal 2).
  `outsOf` (`src/outs/count.ts`) calls every hand below a straight "drawing", and its price counts
  only the cards that improve the hand, so for a hand that may already be winning it would say Fold
  too often: A♥K♥ on K♠7♥2♥4♣ (top pair and a flush draw) folds a pot-sized bet by the outs price
  yet beats K♦Q♦ on 42 of 44 rivers. Such hands get no chip. With a draw, all its outs count, as on
  `/outs/hand`, and the answer prints both of its conditions: "if you need to improve, and these
  cards win". A♥9♥ on K♥7♥2♣4♦ folds at 2 times the call on its 12 outs, though against Q♣J♠ it wins
  on most rivers that miss; the first condition says so.
- **River from the walk.** The bettor is the seat whose bet the player faces on the river.
  Heads-up is known from who is still in. With three or more in, piece H's rule stands: no chip,
  one line. Piece H's range models a big bet (its trait is "bluffs when betting big"), so a bet
  the walk recorded as Small gets no chip, and its habit is never saved from one. A river reached
  by the row keeps PR 19's flow, which assumes a big bet and says so.
- **Flop and turn with a draw (piece C).** The answer is `/outs/hand`'s: outs in groups from
  `outsOf(hole, board)`, the pot slider, the street from the walk or the row. The pot counts
  everything the player can win, as on `/outs/hand`. The chip prices the cards the player will see
  for this call. When a seat with chips is still to act after the player on this street, the
  condition adds "if no one behind you raises", since a raise there can cost the call before the
  next card. On the flop the chip prices both cards when the walk shows every other seat still in is
  all-in, so no one can bet again, counted as `allInExact` does: 9♥8♥ on K♥7♥2♣ calls a heads-up
  all-in at 3 times the call (both cards break even near 1.9), where the next card alone would say
  Fold (it needs about 4.2). Otherwise the chip prices the next card, and when both cards would give
  the other answer at this price, that is the line that would change it, in the one-chip, one-line
  shape of `src/decision/`: for example Fold, "Call if you see both cards: your call is all-in, or
  no one else can bet again". The walk cannot know the player's own stack, and on a flop reached by
  the row it cannot know who is all-in, so the line names the condition rather than guessing it.
  **Side pots.** When a seat that is all-in, on this street or an earlier one, is still in with two
  or more others, the pots may have different players and payoffs, so the answer shows no chip and
  one line ("No advice yet with a side pot"); the walk still records every action. Heads-up, the
  part of a bet the caller cannot match comes back, so there is no side pot.
- **The slider follows the recorded bet.** For the first bet of a street, with k seats calling it
  in full before the player (no Call all-in before the player on this street), the price is the pot
  before the bet ÷ the bet, plus 1 + k. A Small bet (at most half the pot) makes it at least 3 + k;
  a Big bet makes it more than 1 + k and less than 3 + k. The bucket sets where the slider starts:
  it opens on that range, with its half-call steps and both ends included (a Big bet just over half
  the pot is about 3 + k), and can still be moved past it: a player who cannot cover the whole bet
  gets a better price, since the part they cannot match comes back heads-up, and with more players
  in it makes a side pot this plan does not price. The slider always shows: a short stack can make
  the real price fall outside the range (100 in the pot, a Big bet of 75, 20 left to call: 6 times,
  not 2⅓), so the app never decides that the price cannot change the answer. An All-in bet, a raise,
  or a street reached by the row leaves the range open.
- **Exact break-even.** Verdicts compare with integer counts (pot × outs against call × misses),
  not with a rounded multiple: `allInExact(1)` returns 22.50000000000003 today.

## Pieces

Each piece is one PR that passes `yarn check` and the layout test, with unit tests beside the
code. Pieces A, B and C run in that order.

### Piece A: hand state on every street

Needs nothing. `src/table/hand.ts`, `order.ts` (`postflopOrder`), `size.ts` (the half-pot line) and
`TableSession`'s load check, as "Hand state on every street" says. No screen changes. Tests: a hand
walked to the end at 2, 3 and 9 players; check, check, bet, fold, call; a check-raise; undo across
the flop; heads-up, an all-in on the flop offers Call and Fold, not Raise, and ends the walk after
the call; heads-up, Call all-in for exactly the bet ends betting and the player gets no more turns;
heads-up, a small blind's Call all-in for exactly the big blind runs the board out with no check
asked; three-way, an all-in and a call with chips left plays the turn; after an all-in raise over a
bet, Raise is still offered; the same closing move submitted twice leaves the flop waiting for its
first action; after an undo and a different bet, a move drawn before the undo is refused; a move
from the previous hand is refused on a new hand; the walk goes on after the player folds; a free
fold and a Raise against an all-in, written through today's walk, reload unchanged; the four-seat
log above loads unchanged; `restFold` stops at the street's end; after the player folds, Rest runs
to the street's end, and a Rest that leaves one seat ends the hand; a saved hand reloaded mid-turn;
`situationOf` undefined on the flop and unchanged before it.

### Piece B: the walk on screen through the river

Needs A. It reworks PR 19's switch. Takes over queue item 20 (one source for the player's cards).
The street row as above; the board and suit pickers; the walk buttons worded Check or Bet when
nothing is owed, then the size step; "Rest fold" or "Rest check" by what it will do; the walk ending
into New hand; the params following the walk; the river answer reading heads-up and the bettor from
the walk; the no-answer line. Layout URLs for the streets reached by the row (they are page params);
walked states are covered by component tests, since they live in device storage and seeding it would
change `e2e/`. Those tests include one path across a street boundary (walk, undo, reload, resume
with no params), the action words above (Check stays Check after a later bet; a pre-flop fold still
shows on the flop), an old link from an earlier hand dropped, and one from before the app's data was
cleared; a saved heads-up log of an all-in then a Raise, with no format version, loads as ended, not
reset; a bare launch resuming a saved walked turn while a link without `walk` to the same device's
River is dropped; a Small river bet getting no chip; an All-in river bet asking "More than half the
pot?". Spikes: taps per hand at 9 players with two seats seeing the river; whether the row, the walk
and the answer fit at 360 px without scrolling past the answer. Android device check (new pickers
and the walk).

### Piece C: the outs answer on the flop and turn

Needs B, and queue item 19 (the pot price, its factor, slider and words moved into a neutral module;
outs counting and `decideDraw` stay in `src/outs/`). The flop and turn answer for a draw, as above,
in a walked hand and on a street reached by the row. Tests: on a flop reached by the row (no
recorded size), A♥9♥ on K♥7♥2♣ calls at a pot of 3 times the call, and at 2.5 folds with the line
"Call if you see both cards" (12 outs; the next card breaks even at 35/12, about 2.92); 9♥8♥ on
K♥7♥2♣ facing a heads-up all-in in a walked hand calls at 3, and on a flop reached by the row at 3
shows Fold with that all-in line; facing a Small bet the slider starts at 3; facing a heads-up Big
bet the slider opens below 3 and moves to 6 (a short stack); a seat with chips still to act behind
adds "if no one behind you raises"; a pre-flop short all-in carried to a three-way flop shows no
chip and the side-pot line, while heads-up it does not; A♥9♥ on K♥7♥2♣4♦ prints "if you need to
improve"; A♥K♥ on K♠7♥2♥4♣ (top pair and a flush draw) and A♠K♠ on K♥7♥2♣ show no chip; a made
straight shows no chip; a gutshot (4 outs) on the turn calls at exactly 10.5 (4 × 10.5 = 42 misses).

## Open points for the owner

Each point says what merging this plan decides when you leave it as it is.

1. **Suits when they are needed.** Before the flop you pick ranks only, as today; suits and board
   cards are asked at your first turn that needs them. The other way, exact cards from the start,
   costs two taps more on every hand, including the ones you fold. Merging asks when needed.
2. **The street row has two modes.** While you walk a hand, the walk moves it. When you skip the
   walk (one-tap buttons, or nothing entered), you tap Flop, Turn or River to get that street's
   answer, as the River bet switch does today. Merging keeps both.
3. **Bet sizes are coarse.** Others' bets after the flop are Small (up to half the pot), Big or
   All-in, the same step as before the flop; a raise records only whether it is all-in, and a call
   that uses a seat's last chips is one tap on Call all-in. The price you face still comes from the
   pot slider; the bucket sets where it starts (see "The slider follows the recorded bet"). The
   other way, exact amounts, would let the app fill the price but costs a number per bet. Merging
   keeps the buckets and the slider.
4. **Spots with no answer yet** (betting first after the flop; a pair of your own or better
   facing a bet on the flop or turn, even with a draw; a small bet or a raise on the river; a
   side pot with three or more in) show no chip and one line until a later plan answers them.
   Merging accepts that.

## Cuts

None. Every stage is recorded for every seat, as asked on 2026-12-10, including after the player
folds. What this plan leaves to the model plan was already deferred with his yes when he merged
`advisor-and-outs.md` (PR 11): reading an opponent's draw and the defend screen (its open point
6), and profiles, the current read and per-action trust (its open point 4).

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
| Where after-flop work goes          | `opponent-model.md` sends the river range, presented hand and risk-based bluffing to "the after-flop plan", which "needs the seat walk after the flop, which does not exist yet"    | No such plan existed                                                                                                                     | The walk is this plan; advice from the model is `after-flop-advice.md`                                                    |
| Two copies of the advisor plan      | Project files `plans/advisor-and-outs.md` (factor order from the 2026-12-16 draft)                                                                                                  | `docs/plans/advisor-and-outs.md` (updated by PR 16)                                                                                      | The repo's copy; the project-file copy is marked stale                                                                    |
| Where approved plans live           | `docs/plans/README.md`: an approved plan is in this folder                                                                                                                          | `player-model.md` and `ux-principle.md`, approved by him 2026-12-16, lived only in the project files                                     | Both moved here, with superseded lines marked; `player-model.md`'s unapproved additions say merging does not approve them |
