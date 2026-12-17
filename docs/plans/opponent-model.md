# Plan: a computed opponent model that generates the pre-flop answer

Status: proposed 2026-12-17. Merging this file approves it.

Source: Nathaniel, 2026-12-17: "we need to build real opponent modeling later that is based on
real ideas that mean things computationally not just words." Today every pre-flop answer comes
from `src/preflop/rules.ts` and `src/preflop/policy.ts`. Their values are published opinions
(PokerStrategy, PokerListings, PokerNews), and their own comments say they stand "until a
computed opponent model generates them". This plan is that model.

Also read: `GOALS.md` ("Show only what changes the decision"), `advisor-and-outs.md` (the answer
shape in `src/decision/`, the traits of piece G, the river range of piece H), and in the project
files `plans/player-model.md` (profiles, current read, per-action trust).

## What changes for the player

An example first. You hold 4♣4♦. A player raises to 4 blinds and everyone else folds.

- **Today** the answer is "Call if you both have at least 80 blinds". The 80 is
  `DEEP_STACK_BLINDS`, copied from a PokerStrategy chart.
- **With this plan** the same line is computed. A pair flops three of a kind 11.8% of the time
  (`flopSetChance`). Calling 4 blinds into a pot of 9.5 breaks even when
  0.118 × (9.5 + what the raiser pays you later) = 4, so the raiser must pay about 24 more
  blinds when you hit. If the raiser puts in 30% of their stack when they are beaten, that is a
  stack of about 81 blinds. Against a raiser who puts in 60%, the line drops to about 41 blinds.
  The 80 was a guess about one kind of opponent; the new line moves with the opponent you face.

That is the whole idea: every number the answer uses is either computed from the cards, or is a
setting of a named opponent with a stated meaning ("puts in 30% of their stack when beaten").
No rule says "small pairs need deep stacks"; the math finds it.

The screen does not change shape. The answer is still one action chip and one line that says
what would change it. The numbers behind it stay one tap away: "Raise to 6: +1.4 blinds on
average. Call: +0.3. Fold: 0." A seat setting is asked for only when it flips the answer.

## Not in this plan

- After-flop advice. The model plays the rest of the hand to value a pre-flop choice (below),
  but the app does not yet answer flop and turn decisions from it.
- Saved named players. Seats stay anonymous for one session, as `player-model.md` decided.
- Rake, straddles, side pots. The model has no rake; this suits a home game (open point 4).
- A game-theory solver. The model exploits what each opponent does, as `player-model.md`'s
  adversarial stance asks. It does not search for a balanced strategy.

## The model in three parts

Each part is a formula with named inputs. Inputs are of two kinds:

- **Computed**: from the cards by simulation, stored as data by a script, like
  `src/hands/math/win-share.json` today. The app only reads these files.
- **Settings**: numbers that describe how an opponent plays. Each has a default, a meaning in
  chips or shares of hands, and three levels the player can pick on a seat.

### Part 1: ranges as numbers

A **range** is a weight for each of the 1,326 two-card holdings: how likely this player is to
hold it now. All hands start at weight 1, less the cards the player can see.

Hands are ordered by one score, so "the top 12%" means one exact set of holdings. The score is
what the hand is worth seeing a flop heads-up against a random hand, in pots, from part 3:

> score = `a` + `likesDraws` × ((`w` − `l`) × 0.3 + `d`) × 100 / 6

That is the pot share it collects, plus what it wins and loses from stacks, priced at a 30%
pay-off share and a 100-blind stack behind a 6-blind pot. The setting `likesDraws` sets how much
the stack term counts: at 0 the order is by pot share alone; at 2, hands that win big pots
(pairs, suited connectors) move up. Part 3 against a random hand does not depend on any order,
so the score is not circular. Shares are counted in holdings, so AA (6 holdings) is a smaller
share than AKo (12).

A profile is a few settings. These replace the words "raises AA, folds 72o":

| Setting      | Meaning                                                                     | Default | Levels        |
| ------------ | --------------------------------------------------------------------------- | ------- | ------------- |
| `plays`      | Share of hands put in voluntarily when nobody raised before them            | 40%     | 25 / 40 / 60% |
| `raises`     | Share of hands raised when nobody raised before them                        | 12%     | 5 / 12 / 22%  |
| `positional` | How much `raises` grows with fewer players behind; 0 = not at all           | 0.5     | 0 / 0.5 / 1   |
| `reraises`   | Share of the hands that continue facing a raise that re-raise               | 25%     | 10 / 25 / 45% |
| `tricky`     | Share of raises made with hands from outside the raising range              | 5%      | 0 / 5 / 20%   |
| `looseness`  | How much worse than break-even a call they still make, 0 to 1 (part 2)      | 0.3     | 0 / 0.3 / 0.6 |
| `sticky`     | Share of their range that calls any size                                    | 10%     | 0 / 10 / 30%  |
| `paysOff`    | Share of their stack they put in with a strong hand that is beaten (part 3) | 30%     | 15 / 30 / 60% |
| `likesDraws` | Weight of the hit-big credit in their hand order                            | 1       | 0 / 1 / 2     |

The ranges in each situation follow from these settings, never from a list of hands:

- **Opens.** With k players behind, a player raises the top `min(raises × m(k), plays)` of
  hands, where m runs from 1 with 8 behind to `1 + positional` with 0 behind, straight in
  between. They call (limp) with the next `plays` minus that raising share, never below 0.
- **Raises with weaker hands.** A `tricky` share of the raising weight is moved, evenly, onto
  the hands they would otherwise fold.
- **Facing a raise.** Each hand continues by the rule of part 2. Of those, the top `reraises`
  share re-raises.

Example: the default player at 9 players, under the gun (8 behind), raises the top 12% of
hands; on the button (2 behind, m = 1.375), 16.5%. A seat set to "raises a lot" raises 22% and
about 30%.

**How this fits `player-model.md`.** That plan said a profile is a table of how likely each
holding takes each action. The settings above generate that table: for holding h in a given
situation, P(raise | h), P(call | h), P(fold | h). Seeing an action multiplies each holding's
weight by its likelihood, so the range after "seat 4 raised from early position" is computed,
not listed. The rest of that plan maps onto numbers too:

- **Per-action trust** (believe it, unsure, doubt it) is an exponent t = 1, ½, 0 on the
  likelihood. At t = 0 the action changes nothing; at ½ it moves the range half as far, on a log
  scale.
- **Current read** changes `tricky` for one player for one hand: "weaker than it looks" doubles
  it, "stronger than it looks" adds that share to slow-plays (strong hands that only call). It
  resets with the hand.
- **Presented hand and consistency.** The presented hand is the range the default profile would
  have after the same actions. Consistency is the overlap of the two ranges (the sum over
  holdings of √(p × q), 1 when they match, 0 when they share nothing).
- **Traits that exist today.** The trait `raises` (rarely, sometimes, a lot) becomes the
  `raises` setting's three levels. `bluffsBig` (piece H) keeps its shares (10, 22, 40%).

### Part 2: how opponents react to each raise size

An opponent who faces a raise continues with holding h when one of these holds:

- what they expect to win by calling is at least `(1 − looseness)` × the call. Against a raise
  that leaves chips behind, that value comes from part 3, played against the raiser's range.
  Against an all-in there is no later betting, so it is the all-in win share
  (`headsup.json`) × the pot; or
- h is in the top `sticky` share of the hands they hold.

With `looseness` 0 they call only when it pays. With 0.3 they also call when they get back 70%
of the call on average. `sticky` covers players who call whatever the size with any "good"
hand. Because both rules depend on the call amount, the share who continue at 4 blinds, 8
blinds and all-in comes out of the math. Piece C prints that table for the default player at a
few raise sizes, so the owner can check it against his table.

**The best size.** For the player's raise, the answer tries each size in a short list (opens:
2.5, 3, 4, 5, 6, 8, 10, 15 blinds and all-in; over a raise: 2.5, 3, 3.5, 4, 5 times and
all-in) and takes the one worth the most. A bigger raise wins the blinds more often but is
called by a stronger range; the list prices both. Where two sizes are within 0.05 blinds, the
smaller one wins, so the answer does not jump between near-equal sizes.

**The betting tree before the flop.** The player acts. Then every other player still in the
hand answers it, each by their own range and independently: the players behind, and also those
who already acted and now face more chips (callers facing the player's raise, the raiser facing
a re-raise). Each folds, calls or re-raises. If anyone re-raised, the player calls or folds, and
the betting ends. Two steps are enough to price a raise; a longer tree
changes few answers and costs much more time (spike in piece D).

### Part 3: what a hand is worth after the flop

All-in win share treats every hand as if it sees all five cards for free. That misjudges two
kinds of hand:

- **Small pairs** win few pots, but the ones they win are big: when they make three of a kind
  the opponent often pays. All-in win share undervalues them.
- **Big offsuit hands** such as K♠J♦ make a pair often but lose big pots when the opponent has a
  better kicker. All-in win share overvalues them.

The app's `PLAYABILITY_CREDIT` in `src/hands/math/playability.ts` patches the first case with a
guessed bonus (0.15 for a pair). Part 3 replaces the guess with a simulation of a simple
after-flop game, stated in full so it can be tested and changed.

**The after-flop game.** On each of flop, turn and river, each player's cards fall in one class:

| Class  | Cards                                                            |
| ------ | ---------------------------------------------------------------- |
| Air    | No pair and no draw                                              |
| Draw   | A flush draw or an open-ended straight draw (flop and turn only) |
| Pair   | A pair below top pair                                            |
| Top    | Top pair or an overpair                                          |
| Strong | Two pair or better                                               |

Each street, the two classes decide what goes in. Whoever bets, the result is the same:

| Classes that meet      | What happens on this street                                                                                                |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Strong and Strong      | Both go all-in                                                                                                             |
| Strong and Top         | The Top player puts in `paysOff` of their stack over the hand, and the Strong one matches it; no more betting              |
| Top or Strong and Pair | A 2/3-pot bet; Pair calls on the flop and folds on the turn and river                                                      |
| Top or Strong and Draw | A 2/3-pot bet; Draw calls                                                                                                  |
| Top or Strong and Air  | A 2/3-pot bet; Air folds                                                                                                   |
| Top and Top            | A 2/3-pot bet, called                                                                                                      |
| Only Air, Draw or Pair | The player in position bets the pot with Air a `stab` share of the time (default 50%); Air folds to it, Draw and Pair call |

`paysOff` is the opponent's setting, or the app's own rule (30%) when the player is the beaten
one. A hand that is still in after the river goes to showdown, where the cards decide.

The game is not optimal play. It is a stated game that people at a casual table resemble, and
every class and share in it is a number a test can pin.

**What gets stored.** Every amount in the game is either a share of the pot or a share of the
stack, so the value of seeing a flop with hand h against a range splits into four numbers:

> value = `a` × pot + (`w` × their `paysOff` − `l` × the player's own + `d`) × stack

- `a`: the share of the flop pot the hand collects (here a dominated K♠J♦ falls well below its
  all-in share).
- `w`: the stack the hand wins from a beaten opponent, per unit of `paysOff` (here a small pair's
  three of a kind pays).
- `l`: the stack the hand loses when it is the beaten one, per unit of its own pay-off share.
- `d`: the stack won, less the stack lost, when both hands are Strong and go all-in.

Because the value is a sum of these terms, `paysOff` is not a dimension of the stored
table: the app multiplies at answer time. The example at the top is this formula with only the
three-of-a-kind term.

Check against the existing data: with no bets (bet share 0, `paysOff` 0, `stab` 0) the game is a
check-down, and `a` must equal the all-in win share in `win-share.json`. Piece B tests this.

## Generated data, and what the app computes

Expensive work runs once in scripts; the answer is arithmetic over stored tables, fast enough to
run for every flip the answer panel tries.

| File                                 | Script                        | Holds                                                                                                                       |
| ------------------------------------ | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `src/hands/math/headsup.json`        | `scripts/headsup.ts`          | All-in win share of each of the 169 hands against each other (169 × 169)                                                    |
| `src/opponents/math/after-flop.json` | `scripts/after-flop.ts`       | `a`, `w`, `l`, `d`: heads-up for each hand against each hand, and against 2 or 3 opponents by range width; both by position |
| `src/preflop/snapshot.json`          | `scripts/preflop-snapshot.ts` | The default profile's answer in every situation; a test fixture and the review sheet, not read by the app                   |

Heads-up, the table is hand against hand (169 × 169), so it prices any range exactly: the
value against a range is the weighted average over its holdings, whatever order, trust or
`tricky` share made the weights. Against 2 and 3 opponents the table is by width (top 2, 5, 8,
12, 17, 25, 35, 50, 70 and 100% of hands) for each of the three `likesDraws` orders, all
opponents taken at the same width. Size estimate: about 320,000 numbers, about 1.3 MB before
compression; piece B rounds them to the precision the answers need. Four or more opponents use
the 3-opponent table; piece B measures the error.

**Raise sizes become blinds.** The app records a raise today only as small, big or all-in
(`RaiseSize`), but part 2 needs the amount. `Situation.size` becomes a number of blinds, and
all-in. When it is not entered, the answer assumes the raiser's usual open size (4 blinds by
default) and the flip line names the amount where the answer changes ("Fold if the raise is
more than 7 blinds"). The seat walk enters the amount with a slider. This changes a contract
type of `advisor-and-outs.md`, so piece D lists it as a plan deviation.

`decidePreflop(input)` keeps its signature and its factors, with the size now in blinds. Its verdict
becomes: the value of fold (0), call and each raise size, from part 2's responses and part 3's
table; the largest wins. Its `detail` is those values. The rule table and the published sizes go
away:

| Today (published)                                                    | After                                                                  |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `RULES` in `rules.ts`: which hands raise, call or fold per situation | Largest value of fold, call, raise                                     |
| `OPEN_BLINDS` 4, `OPEN_PER_CALLER_BLINDS` 1                          | Best size from part 2                                                  |
| `RERAISE_TIMES` 3, `RERAISE_PER_CALLER_TIMES` 1                      | Best size from part 2                                                  |
| `DEEP_STACK_BLINDS` 80 and the short / deep levels                   | The stack where the action flips, from part 3                          |
| `PLAYABILITY_CREDIT` (pair 0.15, suited 0.05)                        | `w` from part 3 (for the hand order; the Hands tiers are open point 3) |
| `SMALL_RAISE_MAX_BLINDS` 5                                           | The size factor's flip, computed per hand                              |

The stack becomes a number of blinds. Following "make inputs only as fine as the boundaries",
the answer asks which side of the computed line the stacks are on ("Call if you both have at
least 60 blinds"), not for an exact count.

## What stays an assumption, and why

| Assumption                                                                    | Why it stays                                                                           | How it is kept honest                                                                                                       |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Default settings (the profile table above)                                    | There is no data from the owner's games yet                                            | Each is shown in the seat sheet with its meaning; piece E updates `plays` and `raises` from the hands the seat walk records |
| The after-flop game                                                           | Solving after-flop play is too slow for the phone and for 169 hands × 55 bands offline | It is written out in full; piece B reports which pre-flop answers move when each of its shares moves by half                |
| The player's own after-flop play (bets 2/3, pays off 30%)                     | The value of a pre-flop choice depends on how the player plays later                   | These become the app's own after-flop rules when that feature is planned, so the advice is consistent                       |
| Opponents decide independently, and card removal is ignored between opponents | Needed to keep the answer arithmetic                                                   | Piece D compares against a direct simulation on 50 reference spots                                                          |
| The two-step betting tree before the flop                                     | A deeper tree costs much more and changes few answers                                  | Spike in piece D                                                                                                            |
| The hand order used for every range                                           | Real players rank hands differently from each other                                    | `likesDraws` moves it; the order is one function, tested                                                                    |
| No rake                                                                       | Home game                                                                              | Open point 4                                                                                                                |

## Learning a seat from what it does

The seat walk (piece F of `advisor-and-outs.md`) already records every pre-flop action. Each
hand in which nobody raised before the seat acted adds to three counts: such hands seen, those
the seat put chips in voluntarily, and those it raised. Calls and re-raises facing a raise are
not counted here, so the counts match the meaning of `plays` and `raises`.
The `plays` and `raises` settings become an estimate: start from the level the player set (or
the default), counted as if seen over 20 hands, then add the real counts. Example: a
seat set to "raises sometimes" (12%) that raised 6 of its first 10 hands is estimated at
(0.12 × 20 + 6) / (20 + 10) = 28%, past "a lot". The sheet says so, and only when the
estimate moves an answer.

## Show only what changes the decision

- The answer panel stays as it is: one chip, one flip line, numbers one tap away.
- A seat setting is a factor of the answer only where moving it to another level flips the
  action or the size, as `decisionOf` already does for traits. Settings that flip nothing are
  not shown on that answer.
- The seat sheet lists a seat's settings by level, each with its meaning in one line ("raises
  about 1 hand in 8"). The levels stay at three because the answers move at few points.
- The detail line names the numbers that decided it: the value of each action in blinds, and at
  the chosen size the share of players behind expected to call.

## Pieces

Each piece is one PR that passes `yarn check` and the layout test, with unit tests beside the
code. Tests use seeded randomness and cases with exact answers.

### Piece A: ranges and the heads-up table

Needs nothing. `src/opponents/range.ts`: the 1,326-holding `Range`, top-X% and bands counted in
holdings for a given hand order, multiplying by a likelihood with a trust exponent.
`scripts/headsup.ts` writes `src/hands/math/headsup.json`. Tests: AA against KK wins about 82%; the
top 12% holds about 159 holdings; a trust of 0 leaves a range as it was.

### Piece B: the after-flop game

Needs A. `src/opponents/math/afterFlop.ts`, the game of part 3, `scripts/after-flop.ts`, which
writes `after-flop.json`, and the hand order of part 1, which reads it. Spikes: script run time and
file size (target under 400 KB compressed; coarsen the widths or round harder if over); whether the
value stays a sum of the four terms when stacks are short against the pot (below about 4 pots
behind), and if not, the stack levels to add; the error of using the 3-opponent table for 4 or more.
Tests: the check-down case equals `win-share.json`; a pair's `w` exceeds a suited connector's.

### Piece C: profiles and responses

Needs A and B. `src/opponents/profile.ts`: the settings, their levels and defaults, the
situational ranges of part 1, the continue rule of part 2, and the likelihood table per holding.
The trait `raises` maps onto the `raises` setting. No screen change. The PR prints, for the
default profile, the share who continue facing raises of 3, 4, 6, 8 blinds and all-in, for the
owner to check against his table.

### Piece D: the pre-flop answer from the model

Needs C. `decidePreflop` computes the value of each action; `rules.ts`'s table and the sizes in
`policy.ts` are deleted; `scripts/preflop-snapshot.ts` writes `snapshot.json`. **This PR does not
autoland: it waits for the owner**, because it changes the app's answers. Its description lists
every hand and situation where the new answer differs from the published rules, with the number
that decides each. Spikes: the two-step tree against a three-step one on the reference spots;
answer time on Android (target under 5 ms per verdict); the error of the independence
assumption. Android device check.

### Piece E: learning from the seat walk

Needs C. Per-seat counts from the walk, kept for the session, and the estimate of `plays` and
`raises` described above. The seat sheet shows the estimate beside the level set. Can run beside
D.

### Piece F: the river bettor's range from the model

Needs B, C, and piece H of `advisor-and-outs.md` merged (PR 19). The bettor's range on the river
is their pre-flop range carried through the after-flop game, instead of the strongest 30% of all
holdings. `VALUE_SHARE` and `BLUFF_POOL` in `src/postflop/range.ts` go away; `bluffsBig` keeps
its shares. **Waits for the owner**, for the same reason as D.

Order: A, then B, then C; D and E side by side after C; F after B, C and PR 19.

## Open points for the owner

Each point says what merging this plan decides when you leave it as it is.

1. The default settings in part 1's table are the planner's estimate of a loose casual table
   (40% of hands played, 12% raised). Merging uses them until piece E's counts replace them at
   your table.
2. The after-flop game of part 3 is the planner's. Merging approves it as the way to value hands
   after the flop; piece B reports how much the answers depend on it.
3. The Hands screen tiers (`src/hands/tiers.ts`, all-in win share plus a playability bonus) can
   disagree with the table answer for the same hand. Merging leaves the tiers as they are; a
   later piece can derive them from the same model.
4. No rake. Merging assumes a home game without rake.
5. Hand order: merging takes heads-up all-in win share plus the computed hit-big credit as the
   one order every range uses.
