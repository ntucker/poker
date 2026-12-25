# Plan: a computed opponent model that generates the pre-flop answer

Status: proposed 2026-12-17, revised the same day after an adversarial review that simulated the
first draft's after-flop game and found its numbers wrong (see "Review of the first draft" at the
end). Merging this file approves it.

Source: Nathaniel, 2026-12-17: "we need to build real opponent modeling later that is based on
real ideas that mean things computationally not just words." Today every pre-flop answer comes
from `src/preflop/rules.ts` and `src/preflop/policy.ts`. Their values are published opinions
(PokerStrategy, PokerListings, PokerNews), and their own comments say they stand "until a
computed opponent model generates them". This plan is that model.

Also read: `GOALS.md` ("Show only what changes the decision"), `advisor-and-outs.md` (the answer
shape in `src/decision/`, the traits of piece G, the river range of piece H), `player-model.md`
(profiles, current read, per-action trust), and `after-flop.md` (the walk after the flop).

Research behind the choices, kept as its own report: `docs/research/poker-skill.md` (evidence
cards with original sources and ratings, for example that the evidence on physical tells is
weak, which is why the model reads only actions; and that in one large study of online cash
games skill outweighed luck after about 1,500 hands, which says nothing about how many hands a
seat estimate at a live table needs).

## What changes for the player

Two examples first.

**A raise size.** You open to 4 blinds with 3 players behind. If each of them folds to that size
85% of the time, all three fold 0.85³ = 61% of the time, and you win the 1.5 blinds in the
middle at once: 0.92 blinds on average before any flop is seen. At 6 blinds each may fold 90%,
so all fold 73% of the time, but the hands that call are stronger. Today the size is a fixed
"4 blinds plus 1 per caller" from a chart. With this plan, how often each player folds at each
size comes from that player's settings, and the size the app names is the one worth the most.

**A small pair facing a raise.** You hold 4♣4♦ and a player raises to 4 blinds. Today the answer
is "Call if you both have at least 80 blinds", copied from a chart (`DEEP_STACK_BLINDS`). The
chart's reasoning: a pair flops three of a kind 11.8% of the time, so calling 4 into a pot of 9.5
pays only if the raiser pays about 24 more blinds when you hit. That reasoning is too kind: it
assumes your three of a kind always wins and always gets paid. Sometimes the raiser holds a
higher three of a kind or makes a straight, and then you lose your stack. With this plan the app
plays the rest of the hand out against this raiser's range and after-flop habits, and computes
the value of calling at each stack depth. The line is the stack where that value crosses zero,
if it crosses at all. Against a raiser who rarely pays off, there may be no line: the answer is
then simply "Fold".

Every number the answer uses is either computed from the cards, or is a setting of an opponent
with a stated meaning ("folds 85% of hands to a 4-blind raise"). No rule says "small pairs need
deep stacks"; the math finds it or finds that it is false.

The screen does not change shape. The answer is still one action chip and one line that says
what would change it. The numbers behind it stay one tap away: "Raise to 6: +1.4 blinds on
average. Call: +0.3. Fold: 0." A seat setting is asked for only when it flips the answer.

## Not in this plan

- After-flop advice. The model plays the rest of the hand to value a pre-flop choice (part 3),
  but the app does not yet answer flop, turn and river decisions from it. The river range of
  PR 19 keeps its own model until an after-flop plan joins the two. That plan follows
  `after-flop.md`, which builds the seat walk after the flop it needs, and starts once this plan's
  piece B (PR 27) merges.
- How often a bettor bluffs as a function of what the bet risks (`player-model.md`, additions of
  2026-12-16). It belongs to after-flop betting, so to the after-flop plan.
- Saved named players. Seats stay anonymous for one session, as `player-model.md` decided.
- Rake, straddles, and play after the flop across contested side pots (the chips are settled
  exactly; see part 2). The model has no rake; this suits a home game (open point 4).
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
what the hand is worth seeing a flop heads-up against a random hand, as a share of the pot, from
part 3, at a 100-blind stack behind a 6-blind pot, averaged over the two positions. The setting
`likesDraws` picks one of three such orders, computed with the opponent after-flop levels
"folds a lot", default and "pays off a lot": the more a player expects to be paid, the higher
pairs and suited connectors rank. Evaluating a hand against a random hand reads no range from an order,
but training the player's policy does (the reference ranges are bands of an order), so piece B
finds the orders as a fixed point: rounds of training and ordering until no hand crosses a
reference cut. Shares are counted in holdings, so AA (6 holdings) is a smaller share
than AKo (12).

A profile is a few settings. These replace the words "raises AA, folds 72o":

| Setting      | Meaning                                                                              | Default       | Levels              |
| ------------ | ------------------------------------------------------------------------------------ | ------------- | ------------------- |
| `plays`      | Share of hands put in voluntarily when nobody raised before them                     | from 37% VPIP | 25% / default / 60% |
| `raises`     | Share of hands raised when nobody raised before them, with 8 players behind          | from 6% PFR   | 3% / default / 12%  |
| `positional` | How much `raises` grows with fewer players behind; 0 = not at all                    | 0             | 0 / 0.5 / 1         |
| `opensTo`    | Their usual raise, in blinds                                                         | 5             | 3 / 5 / 8           |
| `reraises`   | Share of the hands that continue facing a raise that re-raise (to 3 times the raise) | 4%            | 2 / 4 / 12%         |
| `tricky`     | Share of raises made with hands from outside the raising range                       | 5%            | 0 / 5 / 20%         |
| `gives`      | Blinds they will lose on average and still call a raise (part 2)                     | 1 blind       | 0 / 1 / 3 blinds    |
| `sticky`     | Share of all hands, the strongest, that call any size; never more than `plays`       | 10%           | 0 / 10 / 30%        |
| `afterFlop`  | How they play after the flop: folds a lot, default, pays off a lot (part 3)          | default       | three policies      |
| `likesDraws` | Which hand order they use (part 1)                                                   | default       | three orders        |

**Where the defaults come from.** The only published numbers for live low-stakes play found are
PokerNews's comparison of Las Vegas $1/$2 games with online games, from tracking software
([Donkey Poker: Low-Stakes Live Games Differ from Online](https://www.pokernews.com/strategy/donkey-poker-low-stakes-live-games-differ-online-27134.htm),
2017): the average live player plays 37% of hands and raises 6%, plays "the same number of hands
regardless of position", raises "to 5 BBs", and re-raises about a third as often as online
players. Its 0.8% re-raise figure sits beside the Vegas comparison, and a reviewer reads the
article's table (an image) as labelling it Vegas; the text alone does not say so. It is a share
of all hands dealt, while `reraises` is a share of the hands that continue facing a raise. At the
default continue rule about 20% of hands continue facing a raise, so a `reraises` of 4% gives
about 0.8% of all hands. The article also says Vegas players call raises nearly twice as often
as online players; piece C prints the default's callers per raise beside that as a check, not as
a target. The "a lot" levels of `raises` and `reraises` (12% and 12%) sit
at or above the online numbers (8.5% raised, about three times the live re-raises). No
published data was found for how often players fold to each raise size, so `gives` and `sticky`
stay the planner's estimates (see the assumptions).

The article's 37% and 6% are tracking-software totals, not this plan's settings. Its 37% (VPIP)
counts every hand a player put chips in, including calls of a raise; `plays` counts only hands
where nobody raised first. Its 6% (PFR) counts every pre-flop raise, re-raises included, averaged
over all seats; `raises` counts only the first raise. So 37% and 6% are starting values, not the
defaults themselves. Piece C deals a 9-player table many times with the default profile at every
seat, counts the same two totals, and sets `plays` and `raises` so the totals come out at 37% and
6%. The middle level of each is that calibrated default. Because a player continues against a
raise only with hands inside `plays`, `plays` comes out at or above 37%. `raises` comes out above
6%: PFR counts raises per hand dealt, but a seat facing an earlier raise can only re-raise, and
re-raises are rare (about 0.8% of hands), so first raises must make up the rest of the 6% from
fewer chances.

The ranges in each situation follow from these settings, never from a list of hands:

- **Opens.** With k players behind, a player raises the top `min(raises × m(k), plays)` of
  hands, where m runs from 1 with 8 behind to `1 + positional` with 0 behind, straight in
  between. They call (limp) with the next `plays` minus that raising share, never below 0.
- **Raises with weaker hands.** A `tricky` share of the raising weight is moved, evenly, onto
  the hands they would otherwise fold.
- **Facing a raise.** Each hand continues with the chance given by part 2. Of those, the top
  `reraises` share re-raises.
- **Folded players.** A fold removes weight from the hands the folder would have played. A first
  spike measures whether taking those cards out of the deck flips any answer at 6 and 9 players,
  as `player-model.md` asks; if none flips, folds are not modeled beyond the folder leaving.

Example: the default player raises the top `raises` share (above 6% once calibrated) from every
seat, because `positional` is 0. A seat set to "raises a lot" and to `positional` 0.5 raises 12% under the gun (8 behind)
and 12% × 1.375 = 16.5% on the button (2 behind, m = 1 + 0.5 × 6/8).

**How this fits `player-model.md`.** That plan said a profile is a table of how likely each
holding takes each action. The settings above generate that table: for holding h in a given
situation, P(raise | h), P(call | h), P(fold | h). Seeing an action multiplies each holding's
weight by its likelihood, so the range after "seat 4 raised from early position" is computed,
not listed. Each action's likelihood is computed from the seat's range before that action, not
from a fresh range: a seat that limped and then re-raises re-raises with the top `reraises`
share of the hands that continue from its limping range. Every likelihood is also floored at 2%
of that action's average rate, and never below 0.001 even when that rate is 0 (a learned
`raises` of 0, or no hand continuing), so a legal sequence the model thinks impossible still leaves a
range with positive, normalized weights, spread as a `tricky` action would be. A test plays a
limp then a re-raise for a seat set to 25% `plays`, 12% `raises`, 0 `tricky` and 25% `sticky`,
and checks the weights are finite and sum to 1. The rest of that plan maps onto numbers too:

- **Per-action trust** (believe it, unsure, doubt it) is a mix t = 1, ½, 0 between the
  action's likelihood and its average rate: weight × (t × P(action | h) + (1 − t) × P(action)).
  At t = 0 the action changes nothing. At ½ a hand that never raises keeps half the weight of an
  average hand, instead of dropping to zero.
- **Current read** changes the range for one player for one hand. "Weaker than it looks" doubles
  `tricky` for the actions this hand. "Stronger than it looks" moves the same share of weight
  from the bottom of what they did onto the top 5% of hands, which then count as slow-played.
  It resets with the hand.
- **"Ignore actions"**, the no-information preset of `player-model.md`, is trust 0 on every
  action: everyone still in holds a random hand.
- **Presented hand and consistency** are for reading a bettor after the flop. They move to the
  after-flop advice plan (see "Not in this plan"), which can use them.
- **Traits that exist today.** The trait `raises` (rarely, sometimes, a lot) becomes the
  `raises` setting's three levels. `bluffsBig` (piece H) stays as PR 19 has it.

### Part 2: how opponents react to each raise size

**The value of a call.** For an opponent holding h who faces a raise, the value of calling is

> EV_call(h, s) = value after the call − s

where s is the amount they must add, and the value after the call is the pot after the call
times h's share from part 3, played with h's own `afterFlop` policy. Part 3 plays the hand on
against the raiser's **presented range**: the hands the default profile takes that action with
(an open, a raise over a raise, or a re-raise) from the raiser's seat at that size. Every
opponent reads every other player, the player and other opponents alike, as a default player of
that seat: their choices depend on what they believe, and they do not see anyone's settings.
That range comes from the default profile only, so the player's own answer does not feed back
into it. The player's own value against a raiser, in contrast, uses the raiser's real settings.
All-in is the same formula at zero chips behind, where part 3's share is the all-in win share.
So one price covers every size. Every amount is capped by the effective stack, the smaller of
the two stacks; a player all-in for less gets the rest of a bet back.

**The chance of continuing.** The opponent continues with

> P(continue | h, s) = 1 for h in the top min(`sticky`, `plays`) share of all hands
> P(continue | h, s) = logistic((EV_call(h, s) + gives) / 1 blind) for every other h in their top
> `plays` share
> P(continue | h, s) = 0 for the hands outside their top `plays` share

`gives` is in blinds: the default player still calls when calling loses them up to about a
blind on average. Because a bad call loses more blinds as the raise grows, fewer hands continue
at larger sizes. `sticky` holds the hands that call whatever the size; it never reaches past
`plays`, so a seat set to play 25% and call any size with 30% calls any size with its 25%, and a
learned `plays` below `sticky` shrinks the sticky hands with it. A hand they would not
play even when nobody raised does not call a raise: without that bound, a check with all-in
shares in place of part 3 had the default player continue with 46% of all hands against a
4-blind raise, more than the 37% they play unraised. The logistic makes the edge soft: a hand 1
blind below the line still calls about a quarter of the time (logistic(−1) = 27%), as real
players do.

That check, with the bound, the default settings and a raiser opening the top 6%, puts the share
of all hands that continue from the button at 27, 23, 20, 15, 11 and 10% for raises to 2.5, 4,
5, 8 and 15 blinds and all-in at 100, and from the big blind at 31, 27, 25, 18, 11 and 10%.
Part 3 lowers these somewhat, since it values position and later betting; piece C prints the real
ones.

Test: for every profile level and every seat, the share that continues never passes `plays`. A
regression check, not a law (pots and ranges change with size): for the default profile at
every seat, the share that continues does not rise as the raise grows, all-in included. Piece C prints, for the default player, the
share who continue at each open size of "The best size" below, for the owner to check against his
table.

**The player's value of each action.** Each action is valued over the branches of what the other
players do next. Every seat's chips are kept in a per-seat ledger, folded chips included, until
the branch is settled:

> EV(fold) = 0; when the player owes nothing, EV(check) = the value of seeing the flop with the
> players already in, and the big blind's free check replaces fold
> EV(action) = Σ over branches b: P(b) × (what the player collects in b − what the player adds in b)

- **Branches** are built in acting order, one seat at a time. Each seat that must answer (those
  behind, and those who already acted and now face more chips) folds, calls or re-raises, among
  its legal actions (below). A seat already all-in does not answer but stays eligible for the
  chips it covers.
- **Each answer is priced in its own branch.** A seat's call value uses the pot of that branch,
  every earlier caller's chips included, so its continue chance differs between branches (at 25%
  of the pot and 5 to call, with no `gives`, post-call pots of 16 and 24 give continue chances of
  about 27% and 73%). To keep this arithmetic, each seat's continue share is computed once per
  answer and size as a curve over the pot it could face (16 points from the smallest to the
  largest pot the answer can reach) and each branch reads the curve. Piece D measures, on its
  reference spots, how often the curve changes the action or size against exact sequential
  enumeration, and does not merge while any reference spot changes.
- **A re-raise.** The first seat in acting order that re-raises is the re-raiser; the seats after
  it are taken to fold to it, and the player then calls or folds, whichever is worth more, in
  that branch, with the position between the two. Its size is 3 times the largest raise so far:
  the player's raise when the player raised, or the raise the player called when the player
  called (a squeeze). When nobody had raised yet (the player limped or completed the small
  blind), the raise is an open: its size is the raiser's `opensTo` and the player's call or fold
  is priced against the raiser's real open range from its settings, as for any raiser the player
  faces. Choosing call or fold in each branch, rather than once over averaged dead money,
  matters because the best of the two is not linear in the pot: at 25% and 5 to call, pots of 16
  and 24 are worth 0 and +1, +0.5 on average, while their mean of 20 prices the call at 0.
- **Settlement.** At the end of a branch, chips no other seat matched go back to the seat that
  bet them. The rest splits into layers by how much each seat put in; a layer is won only among
  the seats still in that reached it, and a layer only one such seat reached goes to it
  uncontested. Folded chips stay in the layers they reached. Each contested layer is valued with
  part 3 for the player's share against the other seats eligible for it. Examples, each a test:
  the button opens to 10, the small blind calls all-in for 4 and the big blind folds its 1: 6
  goes back, 9 is contested, and at a 50% share the button's value is 4.5 − 4 = +0.5. Seat A is
  all-in for 4, B puts in 10 and then folds to C's 30: 20 goes back to C, C takes the layer of 12
  that only it reached, and A and C contest 12. In every branch the chips collected equal the
  chips put in.
- **Depth.** With two or more opponents, part 3 is read at one depth per layer: the chips behind
  of the player, capped by the deepest opponent eligible, counted after the chips the branch
  commits, divided by the pot after them.
- **How many branches.** With up to 8 other players there are at most 2⁸ = 256 sets of callers
  without a re-raise, and each possible first re-raiser adds one branch per set of earlier
  callers (up to 128).

**Side pots are only partly modeled.** The chip accounting of each branch is exact, uncontested
layers included. What is approximate is play after the flop when two or more layers are
contested, which part 3 values layer by layer as if each were the only pot. So the answer keeps
its action and adds "Rough: side pots not counted" when:

- two or more layers are contested in a branch that carries the answer: all-in for 20 against
  two players at 100 leaves 60 for all three and 160 for two; an all-in call for 60 against a
  raise to 100 that another seat called leaves 180 for three and 80 for two, while heads-up the
  40 goes back and nothing is rough;
- a contested side pot could form after the flop: an opponent eligible has fewer chips behind
  than the depth used, or the player is the shorter stack and two or more opponents have more
  than the player, in either case by more than a margin piece D measures by simulating side pots
  directly on its reference spots.

Bets still waiting for answers are never side pots, because a branch settles only after every
seat has answered. Every stack and every amount put in is entered per seat, the player's
included. Open point 6.

**One set of betting rules.** One module, `src/table/betting.ts` (piece A), decides the legal
actions, under ordinary no-limit rules
([TDA Rules 45 and 49](https://www.pokertda.com/view-poker-tda-rules/)), for the seat walk's
recorded actions, for the player's candidate actions and for every simulated answer in the
branches:

- A raise adds at least the last full raise. A seat may always go all-in for less, even below the
  minimum raise: facing an open to 4, a seat with 5 may go all-in to 5.
- A seat that has already acted may raise again only when the amount it now faces exceeds the
  price it last acted on by at least the last full raise, counting every all-in since. The player
  opens to 4 (a full raise of 3), a seat goes all-in to 5 and a deep seat calls 5: the player
  owes 1 and may only call or fold. If a second seat then goes all-in to 7 and the deep seat
  calls 7, the player faces 3 more than its 4 and may re-raise.
- Nobody may raise when no other seat still in has chips behind: heads-up, after the small blind
  goes all-in, the deep big blind may only call or fold.
- The big blind facing no raise may check.

`PreflopInput` carries each seat's last acted price and the last full raise, which the walk
derives from the history. The one-tap entry has no all-in-for-less input, so it treats the raise
faced as a full raise. Tests pin each case above. Sizes below the minimum raise are dropped from
the list below, except all-in, which stays whenever the player may raise even when it is below
the minimum (a short stack's only raise may be its all-in); when raising is not legal no raise
is scored or named.

**The best size.** The answer tries each size in a short list (opens: 2.5, 3, 4, 5, 6, 8, 10, 15
blinds and all-in; over a raise: 2.5, 3, 3.5, 4, 5 times and all-in) and finds the largest value.
The action is chosen on the raw values: raise only when the best size beats the best of fold,
check and call. Then, among the sizes that still beat that best non-raise, it names the smallest
worth at least the best size's value minus 0.1 blinds, so the answer does not jump between sizes
that are worth the same. Smoothing never crosses the action boundary: with fold at 0, the best
raise at +0.06 and a smaller raise at −0.03, the answer names the +0.06 size, never the smaller
one and never fold. A test pins this spot.

**Sizes between the listed ones.** A raise the player faces can be any amount: one entered with
the slider, a learned `opensTo` average, or a re-raise capped by a stack. The chips owed are
always the exact amount. The opponent's range and its call values are generated at the sizes
in the list above. A size between two of them is read at the two around it and interpolated
linearly in the size. Above the largest listed size but short of all-in (an open to 16 blinds
with 200-blind stacks), the range and call chances are those of the largest listed size, and the
values are still read at the real depth left behind; the all-in values are used only for a real
all-in, at zero chips behind. A test pins one size
between two generated ones (an open to 5.5 blinds reads 5 and 6, while the price uses 5.5),
one large raise that is not all-in, and one real all-in.

### Part 3: what a hand is worth after the flop

All-in win share treats every hand as if it sees all five cards for free. That misjudges two
kinds of hand:

- **Small pairs** win few pots, but the ones they win can be big: when they make three of a kind
  the opponent may pay. All-in win share ignores that.
- **Big offsuit hands** such as K♠J♦ make a pair often but lose big pots when the opponent has a
  better kicker. All-in win share ignores that too.

The app's `PLAYABILITY_CREDIT` in `src/hands/math/playability.ts` patches the first case with a
guessed bonus (0.15 for a pair). Part 3 replaces the guess with a simulation.

**What each player knows.** In the simulation each player decides from their own cards and from
the bets they have seen, never from the other player's cards. Each player has a **policy**: for
each street, each strength class of their own hand, and each betting situation (first to act,
facing a check, facing a bet, facing a raise), the chance of each action. Bets are 2/3 of the
pot, raises 3 times the bet; every bet is capped at the chips left.

**Strength classes are measured on the board,** so they mean the same thing on every board. A hand's
class is its place among all holdings the board allows, scored as PR 19's `holdingScores` does
(piece B reuses it if PR 19 has merged, and adds it otherwise): the top 5% of holdings, the next
15%, the next 30%, the rest; plus a draw flag on the flop and turn (8 or more cards that move it
into the top 20%). Example: on K♥7♥2♣, 4♣4♦ is in the middle 30% (a pair below top pair); on 4♥7♥2♣
it is in the top 5%. Pure board pairs do not count as the hand's own strength, because every holding
shares them.

**Two kinds of policy:**

- **Opponents** use one of three policies set by `afterFlop`: folds a lot, default, pays off a
  lot. Each is a table of chances by class and situation. "Pays off a lot" calls more bets with
  the top 20% and the middle 30%. The three tables are written in `afterFlop.ts`, listed in the
  piece's PR, and are assumptions (below). The tables' fold chances are for bets and raises at full
  size; facing one the stack capped, an opponent folds that chance times the price ratio (the
  call over the pot after it, against the same at full size) and calls the rest. Without this,
  piece B found opponents folding as often to a tiny all-in as to a full raise, which made every
  hand worth about 0.9 pots at 1 pot behind.
- **The player** uses the app's own policy: the best response to the default opponent policy,
  computed once by the script and then frozen before any hand-against-hand value is computed.
  Its decisions depend only on an **information key**: the street, the player's own class and
  draw flag, the betting so far on this street, position, the stored depth, the number of
  opponents, and the pre-flop line (one of five, from nobody raised to the player called a
  re-raise; see "Generated data, and what the app computes"). A key is never a function of an
  opponent's cards, so it is a policy a person can follow; a test changes the opponent's cards at
  a fixed key and checks the decision does not move. The best response is trained against a
  stated **reference distribution**: for each pre-flop line, the opponents' holdings come from
  the default profile's range for that line and the player's from its own default range for that
  line, at the stored depths and positions, with the opponents on the default policy. When
  nobody raised, the out-of-position seat is the big blind, whose free check is not a voluntary
  play: it holds every hand it did not raise, against the limper's band (a completed small
  blind, the rarer case, plays as this one). At each
  key the response takes the action worth most on average over the opponent holdings consistent
  with the bets seen. Improving one key at a time can stop at a policy that no single key can
  improve but another policy beats, so piece B trains from several starting policies, keeps the
  one worth most on the training deals, and reports how far apart the starts end. The key and
  the distribution matter: a 2/3-pot river bet needs about 28.6%
  to call, so one key calls if its holdings win 40% and folds if they win 20%. The policy becomes
  the starting point of the app's after-flop advice in a later plan.

Because both policies are fixed tables, the value of a hand against a range is the weighted
average of its value against each holding in that range. So one hand-against-hand table prices
any range, whatever order, trust or current read made the weights. It is exact up to suits:
the opponent's holdings of one hand (the 4 AKs, say) count as equal, though beside the player's
suits they differ. For the player's own holding this is exact, as renaming suits maps each of a
hand's holdings onto the others. It matters only for a range that weights one hand's holdings
unequally; piece B measures how far those holdings spread on reference spots.

**Position** is who acts first. The player in position sees a check or a bet before deciding.
Because the player's policy is a best response, it can use what it sees, so in position is
usually worth at least as much as out of position. That is a diagnostic piece B reports, not a
law: against an opponent who checks and folds when first but bluffs when checked to, an
out-of-position check-raise can earn more than an in-position bet.

**What the tables store.** For a hand at the flop, its value is its net chips from the flop on,
per chip in the pot at the flop: (chips it collects − chips it puts in after the flop) ÷ the pot
at the flop. Examples to pin in tests: from a 10-blind flop pot, a hand that puts in 6 more and
loses is worth −0.6 pots; one that puts in 3 and is called by an opponent who puts in 3, then
wins, is worth (16 − 3) ÷ 10 = +1.3 pots; a split pot of that hand is worth (8 − 3) ÷ 10 =
+0.5. In every deal the players' values add up to exactly 1 pot. In a check-down nobody puts in
more, so the value is the win share, as the check-down test requires. This is what "share" means
in part 2: the value after a call is the pot after the call times this value.

**Ties.** When holdings score the same on a board (on a river board that plays for everyone,
all of them do), each takes the class of the best place among them: its place is the share of
holdings that score strictly higher. Holdings that tie never land in different classes by suit
order. A fixture with a board that plays for everyone pins this.

**Stack depth.** The value per pot depends on how many pots are behind, because a capped bet is
smaller than the policy wants. It is stored at 0 pots behind (all-in: the all-in win share), 1,
2, 4, 8, 16 and 32 pots behind, and read between them; deeper than 32 reads as 32. Piece B measured how
much that moves values against a random hand (at most 0.04 pots at 40 pots behind, 0.14 at 64);
whether it changes an answer is not verified, so piece D treats answers within that margin as
near ties. A 100-blind stack behind a 9.5-blind pot is
about 10 pots.

**More than one opponent.** The same policies run with every player still in, acting in seat order;
the pot goes to the best hand among those left at the river. Multiway values are stored for 2, 3, 4,
6 and 8 opponents, and 5 and 7 are read straight between their neighbours. Each opponent's range is
a band of the default hand order (top cut and bottom cut, on a grid of 0, 5, 12, 25, 50 and 100%),
and values are also stored by depth, the player's place in the acting order (first, middle, last)
and the opponents' `afterFlop` policy. A band too narrow for every opponent to hold a hand is
widened one grid step at a time, its bottom cut lowered, until the same band is stored at both
counts read. The owner chose this grid (2026-12-18) over every count and an 11-point grid: the
multiway game is sampled, not enumerated, and the full grid's values would carry 0.2 to 1.7 pots of
sampling error. Piece B2 measured the stored values' standard error at 0.01 pots all-in and a median
of 0.2 pots at 32 pots behind (`flop/index.json`, by depth). Predicting 3 from 2 and 4 differs from
the stored 3 by a median of 0.014 pots all-in and 0.14 at 32 pots behind. These gaps only describe
the tables: sampling noise can cancel the error of reading between counts as well as add to it (AA
all-in against the raw 0–100% band: the midpoint of 2 and 4 misses the stored 3 by 0.001, but the
midpoint of 4 and 6 gives 0.515 at 5 against 0.492 from the independent 10-million-deal simulation
in `win-share.json`), so they are neither a bound on reading 5 or 7 nor an error term to add. The
true count matters even all-in: AA wins about 49.2% against five random hands and 34.6% against
eight, and nine equal 10-blind stacks with 72o, 4 in and 6 to call for a final pot of 90, are worth
about −1.16 blinds at the real eight opponents (5.38%) but +1.74 if read as five (8.60%).

- **Projection.** A seat's weighted range is summarised by the points of the default order holding
  10% and 90% of its weight. Half trust in a top-10% raise leaves 55% of the weight in the top tenth
  and 45% spread below; its band is the one those two percentiles give, not the top 10%.
- **Mixed seats.** The app averages those unrounded cuts over the seats, then rounds each to the
  nearest grid point, keeping at least one grid step between the cuts; when their `afterFlop`
  policies differ, it averages the values at each policy, weighted by how many use it.
- **Bounded error.** Piece B2's band error gate measures, on reference spots with soft ranges (trust
  ½), differing bands, mixed policies and 5 or 7 opponents, how often the call-or-fold answer
  changes, beyond two combined standard errors, from a direct simulation with the real weights (see
  piece B2 for what it compares). Spot kinds that change more than 1 in 20 reference answers do not
  get more stored tables: their answers add "Rough: ranges simplified" to the line.

**Tests that the simulation is sane.** Each runs in piece B, before anything reads the tables:

- In every simulated deal, the chips collected equal the chips put in.
- With every policy set to check and call, the game is a check-down. The same seeded deals run
  through the simulation and through an exact showdown evaluator must give identical results.
  Against `win-share.json` the shares are compared with one tolerance for the whole set of 169
  hands, from the combined sampling error of both, not 169 separate cutoffs.
- Five deals worked by hand, each with its exact expected result written in the test.
- Against a random hand, no hand is worth more than AA.
- The value per pot moves smoothly with depth, and at 0 pots behind equals the all-in win share.
- Diagnostics, reported rather than enforced: in position against out of position for every hand
  against a random hand.

The review of the first draft found that a simpler "classes meet, chips go in" game failed the
in-position check and the AA test: 4♣4♦ out of position was worth more than AA. The tests exist so
that kind of result stops piece B, not the answers.

## Generated data, and what the app computes

Expensive work runs once in scripts; the answer is arithmetic over stored tables.

| File                                 | Script                        | Holds                                                                                                                                                                                                                                    |
| ------------------------------------ | ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/hands/math/headsup.json`        | `scripts/headsup.ts`          | All-in win share of each of the 169 hands against each other (169 × 169)                                                                                                                                                                 |
| `src/opponents/math/flop/<hand>.bin` | `scripts/after-flop.ts`       | For one of the player's 169 hands, in binary (`tableFile.ts`): share per pot against each of the 169 hands, by pre-flop line, depth, position and opponent policy; and (piece B2) multiway by band, line, depth, acting place and policy |
| `src/opponents/math/orders.json`     | `scripts/orders.ts` (piece B) | The three hand orders of part 1, computed against the fixed reference profile only, so recalibrating the default never changes it; `scripts/after-flop.ts` reads it                                                                      |
| `src/opponents/math/calls.json`      | `scripts/calls.ts` (piece C)  | For each opponent hand: share per pot against each presented range (one per seat, action and size), by depth, position and the caller's own policy                                                                                       |
| `src/preflop/snapshot.json`          | `scripts/preflop-snapshot.ts` | The default profile's answer in every situation; a test fixture and the review sheet, not read by the app                                                                                                                                |

The player holds one hand per answer, so the app loads only that hand's file: about 169 × 5 lines ×
6 depths × 2 positions × 3 policies ≈ 30,000 numbers heads-up (the all-in depth comes from
`headsup.json`), plus 5 counts × 15 bands × (1 all-in + 5 lines × 6 depths × 3 places × 3 policies)
≈ 20,000 multiway (piece B2): 101,512 bytes per hand file, and for AA 83 KB compressed. The
pre-flop line is part of the key because the player's policy depends on it, so one hand can be
worth different amounts on different lines. There are five lines: nobody raised; the player
raised and was only called; the player called one raise; the player made the last re-raise; the
player called a re-raise. A pot with more raises than that maps to the last two lines by who
made the last raise, since the ranges are already narrow there. The
opponents' side, `calls.json`, is needed for every hand an opponent might hold, but only against
the few presented ranges, so it stays small. Piece B reports the real sizes; the target is under
450 KB per hand file and 300 KB for `calls.json`, compressed. The files ship inside the app (the
APK and the Pages build), never fetched from elsewhere, and load on demand from there. An answer
is tied to the hand it was asked for, so a file still loading for an earlier hand can never show
its verdict. Piece D tests a never-opened hand offline in the release APK, the real Pages base
path, and switching hands while a file loads.

Every table stores value per pot, never chips. The app applies the real pot and the real price
when it answers: a caller's value is (the pot after its call, counting every earlier caller's
chips) × the stored value − the chips it owes. The key holds only what changes the stored
number: the hand, the presented range (seat, action, size), the depth in pots and position, and
the caller's policy. Dead money changes two things: the pot the stored value is multiplied by,
and the depth in pots it is read at, since the same chips behind are fewer pots when the pot is
bigger. So a raise to 12 with and without earlier callers, at equal stacks, reads the table at
two depths. Tests pin two pairs: one with stacks set so both spots have the same depth in pots,
where the same stored number gives different call values only through the pot; and one at equal
stacks, where the lookup uses each spot's own depth.

**Which piece makes which table.** Piece B's tables do not depend on any profile: each hand against
each hand. Besides the player's tables, piece B's script writes a working table that is not shipped:
each hand against each hand with both sides on opponent policies, the caller on each of the three
and the raiser on the default, by depth and position. That is the game a call is priced in (part 2:
the caller plays its own `afterFlop` policy against the raiser). Presented ranges depend on the
default profile, which piece C calibrates, and the calibration itself needs call values. So piece C
computes a candidate profile's call values from that working table, weighted by that candidate's
presented ranges, while it searches for the calibrated default; then `scripts/calls.ts` writes
`calls.json` for the chosen default. The player's after-flop policy is trained against the default
profile's ranges, so piece B trains it against a fixed reference profile (`plays` 37% and `raises`
6% taken as settings), and piece C reruns `scripts/after-flop.ts` with the calibrated default and
ships the regenerated player tables in its own PR. The three hand orders of part 1 are not
regenerated by that rerun: piece B's `scripts/orders.ts` computes them against the fixed reference
profile and writes them to their own file, `src/opponents/math/orders.json`, and every later step
reads that file. Its generator inputs are the reference profile, the opponent policy tables, the
grids and the script version, none of which piece C changes, so its fingerprint still matches after
calibration; the calibrated default and the retrained player policy are inputs of the other tables
only. So the orders that `plays` and `raises` were calibrated with are the orders that ship. Piece C
also reports how many hands would move in each order under the retrained policy; if any hand would
cross the calibrated `plays` or `raises` cutoff, the PR says so and waits for the owner instead of
shipping. Every fingerprinted file (the orders, policies and tables) records a fingerprint of all
its own generator inputs (for the player tables: the policy tables, the grids, the default settings,
the default order's hand keys and the script version), and a test recomputes the fingerprints and
fails on any mismatch, so no change of input can ship stale tables. The gate report
`flop/multiway-gate.json` has no fingerprint and is rerun separately (AGENTS.md).

**Raise sizes become blinds.** The app records a raise today only as small, big or all-in
(`RaiseSize`), but part 2 needs the amount. `Situation.size` becomes a number of blinds, or
all-in. When it is not entered, the answer uses the raiser's `opensTo` for an open and 3 times
the raise before it for a re-raise, and the flip line names
the amount where the answer changes ("Fold if the raise is more than 7 blinds"). The seat walk
enters the amount with a slider. Only the amounts a seat opens to (its first raise in a hand)
update its `opensTo`; re-raise amounts do not (see "Learning a seat from what it does").

**`decidePreflop`.** Its verdict becomes: the value of fold (0), call and each raise size, from
part 2; the largest wins, as above. Its `detail` is those values. The rule table and the
published sizes go away:

| Today (published)                                                    | After                                                         |
| -------------------------------------------------------------------- | ------------------------------------------------------------- |
| `RULES` in `rules.ts`: which hands raise, call or fold per situation | Largest value of fold, call, raise                            |
| `OPEN_BLINDS` 4, `OPEN_PER_CALLER_BLINDS` 1                          | Best size from part 2                                         |
| `RERAISE_TIMES` 3, `RERAISE_PER_CALLER_TIMES` 1                      | Best size from part 2                                         |
| `DEEP_STACK_BLINDS` 80 and the short / deep levels                   | The stack where the action flips, if any, from part 3         |
| `PLAYABILITY_CREDIT` (pair 0.15, suited 0.05, connected +0.05)       | Part 3 (for the hand order; the Hands tiers are open point 3) |
| `SMALL_RAISE_MAX_BLINDS` 5                                           | The size where the answer flips, computed per hand            |

The stack becomes a number of blinds. An amount the player has entered is kept exact. When it is
not entered, and following "make inputs only as fine as the boundaries", the answer asks which
side of the computed line the stacks are on only when the answer has one stack boundary; with
more than one, it asks for the amount.

**Contract changes**, which piece D lists as plan deviations of `advisor-and-outs.md`:

- `PreflopInput` gains, for each seat still in, its settings, its stack and the amount it has
  put in this hand; the player's `stack`, the player's amount put in and the raise size become
  numbers of blinds (or all-in). The amounts are what the side-pot caveat and the depth after
  the action need.
- `PreflopInput` also gains `folded`: the amount each seat that has since folded put in, kept
  per seat because settlement places each folded amount in the layers it reached. The pot is
  always computed, never stored: the folded amounts plus the amounts put in by the player and by
  every seat still in. So a flip of the raise size or of the callers changes the pot with them,
  while the folded chips stay. Folded chips matter: a player who limped for 1 and then folded to
  a raise leaves that blind in the pot, and without it two tables with the same players left can
  need different answers (at 25% of the pot and 5 to call, final pots of 18 and 22 are worth
  −0.5 and +0.5 blinds). From the seat walk, `folded` is every folded seat's contribution.
- **The one-tap entry has no record of each seat,** so it works out every **seat assignment**
  that fits what was tapped: which seats could have made the raise and each call, from the
  acting order (the blinds act last before the flop, and a caller of the raise acts after the
  raiser) and the raiser's seat when it is set. Seats still to act after the player are seats
  still in with only their blind put in (the player opening from the button with both blinds to
  act sees a pot of 1.5). Each assignment is its own state, with its own stacks, profiles,
  positions and the player's acting order after the flop; a seat that acted before the player
  and is in no role folded, its blind in `folded`. Examples: heads-up, a raise is always the
  small blind's (raising to 3 makes a pot of 4, not 4.5); six-handed with the player in the big
  blind, the button's raise to 4 and one caller of it leave only the small blind as the caller.
  When the cutoff raises instead, the caller can be the button or the small blind: two states.
  The answer evaluates every feasible assignment. When all give the same action, size and
  caveat, it shows that answer. Otherwise it asks about the one role whose seat separates the
  disagreeing assignments (the raiser, a re-raiser or one caller), one tap per question, until
  the assignments left agree, or offers the seat walk. An input no assignment fits (a known small-blind raiser and a caller before the big
  blind on the first round) is refused, and factor taps and saved inputs are held to the
  feasible assignments.
- Chips from other folded seats, unknown to the one tap, are assumed to be 0 and become a factor
  of the answer like the others: its line shows only when some amount of folded chips would flip
  the answer ("Call if more than 3 blinds were put in by players who folded"), and is dimmed
  otherwise. A tap on that line sets the amount like any other factor: the one-tap page value
  gains it beside the situation and the stack, saved with them and cleared with them on a new
  hand, so the next answer uses the amount the tap set instead of rebuilding 0.
- Tests: a walk where a limper folds to a raise, whose pot includes the limp; a one-tap spot
  where the folded-chips factor flips the answer, and the tapped amount survives the save and the
  next answer; the small blind's raise against the big blind; the six-handed button raise with
  one caller; the cutoff raise with one caller, two states, asking only when they differ; a
  refused impossible input; an unopened pot with both blinds to act, whose blinds are not folded;
  and a size flip whose pot moves with the size.
- The verdict gains an optional caveat that the line shows, used for "Rough: side pots not
  counted" and "Rough: ranges simplified"; the action chip is always given.
- `RaiseTo` gains an all-in form, since all-in is one of the sizes the answer can name.
- `hasDecision` stops reading `rulesFor`: the player has a decision whenever they owe chips or
  a raise is legal for them (see "One set of betting rules"); owing chips alone does not
  make raising legal.
- `decisionOf` requires a factor's value to be one of its listed values. A setting learned from
  the walk (piece E) is an estimate, not a level, so a learned setting is not a factor: it is
  shown in the detail and not asked. For numeric factors (sizes, stacks), piece D inserts the
  current exact value into the candidate list, as `src/outs/decide.ts` does, so an open to 5.5
  passes the check when the list holds 5 and 6. The search candidates stay bounded: sizes are
  the listed sizes plus the current one; stacks are every 5 blinds up to 50 and every 10 up to
  200, plus the current one. A flip found between two candidates is refined by bisection to the
  nearest half blind before the line names it. Values need not move one way with the stack (a
  deeper stack can make a call worse), so an interval whose two ends agree is also bisected
  when the value at either end is within 0.1 blinds of the next action's. A flip and flip back
  narrower than one step can still be missed; piece D scans every blind from 1 to 200 on its
  reference spots, reports how often that happens, and benchmarks the complete search on a spot
  with no flip.

The approved shape tests of `advisor-and-outs.md` piece E carry over as tests of the computed
answer: AA never folds; 72 offsuit never puts in more chips than it must; a hand that opens with
k players behind also opens with fewer. Where one fails, the PR shows the hand and the numbers
behind it, and the owner decides whether the test or the model is wrong.

**Time per answer.** The worst case is 8 opponents who can all answer. Each seat's continue
curves come first: per size, 16 pot points over the opponent hands its range holds, about
8 × 9 × 16 × 169 ≈ 195,000 table reads and logistics. Then the branches: per size, 256 sets of
callers without a re-raise plus 255 sets of earlier callers across the possible first
re-raisers, each a curve read and a settlement, about 4,600 for 9 sizes. One verdict under 30 ms
on Android is the target. Flips multiply that, and so does each feasible seat assignment of the
one tap. To bound flips, the answer tries them only for what its situation depends on: the
raiser's settings, and for players behind one shared level of `gives` and `raises`, not each
seat's own; a flip recomputes only the curves of the seats it changes. That is at most about 20
extra verdicts. Piece D measures the worst case with all its flips on a real device; if it is
over 300 ms, the curves drop to 8 points and piece D reports the answers that changes. A flip is
shown whenever it changes the action or the size, however small the value difference; when the
two actions are worth within 0.1 blinds of each other, the detail says the choice is close.

## What stays an assumption, and why

| Assumption                                                                                                                                     | Why it stays                                                                | How it is kept honest                                                                                              |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Default settings (the profile table above)                                                                                                     | They come from one 2017 article on Las Vegas $1/$2, not the owner's games   | Each is shown with its meaning; piece E learns `plays`, `raises` and `opensTo` from the walk                       |
| `gives`, `sticky` and the 1-blind softness of the continue rule                                                                                | No published data on folds by raise size was found                          | Piece C prints the continue share at each size for the owner to check                                              |
| The three opponent after-flop policies                                                                                                         | The app records no after-flop actions until `after-flop.md` piece B         | Written as tables in one file and listed in piece B's PR; piece B reports which pre-flop answers move between them |
| The player's after-flop play is the best response to the default policy and reference distribution                                             | The value of a pre-flop choice depends on how the player plays later        | Its information key and distribution are stated in part 3; it becomes the start of the after-flop advice           |
| Bet 2/3 pot, raise 3 times, strength classes at 5 / 15 / 30 / 50%                                                                              | A smaller set of choices keeps the simulation fast                          | Piece B reruns with bets of 1/2 and 1 pot and reports the answers that move                                        |
| Opponents read every other player as a default player                                                                                          | They do not see anyone's settings                                           | Piece C prints the presented range per seat, action and size                                                       |
| Continue curves per seat; multiway uses one projected average band; a re-raise is answered heads-up; contested side pots valued layer by layer | Needed to keep the answer arithmetic                                        | Piece D compares sequential enumeration and a direct simulation on 50 reference spots; piece B2 gates the bands    |
| The two-step betting tree before the flop                                                                                                      | A deeper tree costs much more                                               | Piece D compares a three-step tree on the same spots                                                               |
| A learned setting starts as if seen over 20 hands (20 opens for `opensTo`)                                                                     | A few hands say little; the level the player set should count for something | Piece E shows the estimate beside the hands it is based on                                                         |
| No rake                                                                                                                                        | Home game                                                                   | Open point 4                                                                                                       |

## Learning a seat from what it does

The seat walk (piece F of `advisor-and-outs.md`) records every pre-flop action; from piece D on it
records raise amounts in blinds. From `after-flop.md` piece B it also records the flop, turn and
river; the estimates here count pre-flop actions only. The estimates are recomputed from the session's recorded hands
each time, never incremented, so an undo, a reload or a reset of the hand or the dealer cannot
count a hand twice or keep an undone action. Only actions a seat took count: a "rest fold" the
walk fills in for seats not yet entered is a forecast, not an observation. Hands saved before
piece D carry only a size bucket (small, big, all-in): they count for `plays` and `raises` and
never for `opensTo`, and old hands and URLs still load, with the amount unknown. A test runs
entry, undo, fold and reload and checks the counts. A hand counts
for a seat when nobody raised before it acted. The big blind's free check does not count as
putting chips in, although `src/table/hand.ts` records it as a call. For each counted hand the
seat adds: one hand seen, one if it put chips in, one if it raised, and m(k) for the players
behind it (k), with m from part 1 at the seat's current `positional`.

- `plays` = (prior × 20 + chips put in) / (20 + hands seen)
- `raises` is the value x in [0, `plays`] that maximizes the likelihood of the counts under the
  rule the model uses, plus the prior:
  Σ over counted hands of log q(k) if it raised, log(1 − q(k)) if not, with
  q(k) = min(`plays`, x × m(k)); plus 20 × (prior × log x + (1 − prior) × log(1 − x)), the prior
  as 20 hands at m = 1. A one-dimensional search over x finds it. When every counted hand has
  m = 1 and none is capped, this is exactly (prior × 20 + raised) / (20 + hands seen); otherwise
  there is no closed form (a prior of 8% and 6 raises in 10 hands at m = 2 gives 20.6%, not the
  19% of dividing by Σ m(k)). A hand whose q is capped for some x still counts: it says x is high
  enough to reach the cap only if it raised about as often as `plays`. Tests: the m = 1 case
  against the formula; that m = 2 case at 20.6%; only capped hands, raising often and rarely;
  capped and uncapped mixed.

The m(k) inside the likelihood takes out the effect of position, so a seat seen mostly on the
button is not read as raising more: a raise from the button, where m(k) is large, counts as less
evidence of a high x than a raise from an early seat. Example: a seat set to "raises sometimes"
(the calibrated default; say 8%) that raised 6 of 10 hands from early seats (m = 1) is
estimated at (0.08 × 20 + 6) / (20 + 10) = 25%, past "a lot" (12%).

- `opensTo` = (prior × 20 + the sum of the amounts it opened to) / (20 + opens), with the prior
  as 20 opens at the level the player set. Only first raises with a measured amount count;
  re-raise amounts and bucketed sizes do not.
  Example: a prior of 5 blinds and two opens to 10 give (100 + 20) / 22 = 5.5 blinds.

The sheet shows a learned estimate only when it moves an answer.

## Show only what changes the decision

- The answer panel stays as it is: one chip, one flip line, numbers one tap away.
- A seat setting is a factor of the answer only where moving it to another level flips the
  action or the size, as `decisionOf` already does for traits.
- The seat sheet shows the settings that currently flip an answer for that seat, and those the
  player set or the walk learned. The rest are behind "More". Each has its meaning in one line
  ("raises about 1 hand in 8"). The levels stay at three because the answers move at few points.
- The detail line names the numbers that decided it: the value of each action in blinds, and at
  the chosen size the share of players expected to call.

## Pieces

Each piece is one PR that passes `yarn check` and the layout test, with unit tests beside the
code. Tests use seeded randomness and cases with exact answers.

### Piece A: ranges and the heads-up table

Needs nothing. `src/opponents/range.ts`: the 1,326-holding `Range`, top-X% and bands counted in
holdings for a given hand order, and updating by a likelihood with trust and the 2% floor.
`src/table/betting.ts`: the one set of betting rules of part 2, with its tests. `scripts/headsup.ts`
writes `src/hands/math/headsup.json`. Tests: AA against KK wins about 82%; the top 12% holds about
159 holdings; trust 0 leaves a range as it was; trust ½ never sets a weight to zero.

### Piece B: the after-flop simulation

Needs A. `src/opponents/math/afterFlop.ts`: strength classes, the three opponent policies, the
player's best-response policy, and the simulation; `scripts/after-flop.ts` writes the tables;
`scripts/orders.ts` writes the three hand orders of part 1 to `src/opponents/math/orders.json`
from the fixed reference profile alone, and later runs read it. The sanity tests of part 3 pass before anything else lands.
**This PR waits for the owner**: its description shows, for about 20 hands from AA to 72o, the
value per pot in and out of position against a random hand and against a raiser of the top 8% (a fixed reference near the default; the
calibrated default comes later, in piece C), at 10
and 40 pots behind, the three opponent policy tables, the player's policy by information key,
and the in-position diagnostic. Spikes: run time (target under one core-hour), file sizes, the
multiway band error gate, and bet sizes of 1/2 and 1 pot.

### Piece B2: multiway after-flop tables

Split from piece B by the owner (2026-12-17): piece B ships the heads-up tables, the hand orders
and the working table; piece B2 adds the multiway values of part 3 ("More than one opponent") to
each hand's file, with the player's policy trained per number of opponents, and the multiway
band error gate. Piece C does not need it; piece D does.

Built in PR 45 (2026-12-18). The tables take about 90 minutes on 4 cores. 16 of the 450 trained
policies hit the 30-sweep limit without converging and keep the best policy seen (`flop/index.json`,
`cycledPolicies`). The band error gate (`flop/multiway-gate.json`, from `scripts/multiway-gate.ts`)
compares two simulations at 40 spots per kind, at positive depths only: the real ranges, and the
projected band at the stored counts that bracket the real one, mixed by count and policy as the
reader mixes them; for 5 or 7 opponents the direct simulation plays the policy of the count below,
and each projected count plays its own. It scores the call-or-fold answer at 10 prices and never
raise sizes, and a kind is rough when more than 5% of its answers change by more than two combined
standard errors. Soft ranges are rough (35 of 400 answers change, 27 beyond noise); 5 or 7 opponents
(14, 10), differing bands (13, 3) and mixed policies (9, 6) pass. The gate does not read the stored
tables. Read through `multiwayValueAt` instead, more answers change against the same real-range
simulations: soft 59, differing 25, mixed policies 18 and 5 or 7 opponents 29 of 400 (58, 24, 15 and
28 beyond two of that simulation's standard errors, the tables' own error not counted), so differing
bands and 5 or 7 opponents may be rough as the app reads them. These are results for the seeded
groups, not clean tests of one cause: per-seat draws gave every seat the same level in 4 of 40 mixed
spots and the same band in 2 of 40 differing spots, and in 16 of 40 between spots projection also
moved the band (98o against 7 at 12–100% reads 0.146 pots, at 25–100% 0.509), so a change there is
not all from reading between counts. Piece D scores the reader before it relies on the gate's
verdicts. Piece D's near-tie margin includes the stored values' standard errors, not only the gate;
`flop/index.json` summarises them by depth (median and largest) and stores no error per value, so
piece D states which estimate it uses when it scores the reader.

### Piece C: profiles and responses

Needs B. `src/opponents/profile.ts`: the settings, their levels and defaults, the situational
ranges of part 1, presented ranges, the continue chance of part 2, and the likelihood table per
holding. The trait `raises` maps onto the `raises` setting. No screen change. The PR prints the
default player's continue shares at each size, its callers per raise beside the article's, the
folded-cards spike, and the calibration of `plays` and `raises` to the published 37% and 6%
(part 1). It reruns `scripts/after-flop.ts` with the calibrated default and ships the
regenerated player tables (the hand orders stay as piece B wrote them, and the PR reports any
hand that would cross a calibrated cutoff under the retrained policy), and `scripts/calls.ts`
writes
`calls.json` for the calibrated default.

### Piece D: the pre-flop answer from the model

Needs C. `decidePreflop` computes the value of each action; `rules.ts`'s table and the sizes in
`policy.ts` are deleted; `scripts/preflop-snapshot.ts` writes `snapshot.json`; the contract
changes above; the walk and saved hands record raise amounts in blinds. **This PR waits for the
owner**, because it changes the app's answers. "Every situation" of the snapshot is a finite
fixture matrix: each position, at 2, 6 and 9 players, in each situation (unopened, limpers, a
raise, a re-raise), at each listed size and one size between two listed ones, at 20, 50 and 100
blinds, plus the near-tie spots and every fixture named in this plan. Its description lists
every hand and situation where the new answer differs from the published rules, with the number
that decides each, and reports the approximation error against direct simulation, not only the
differences. Spikes: the three-step tree, the continue-curve error against sequential
enumeration, and the side-pot margin, on 50 reference spots; answer time on Android, measured on
the worst case above with all its flips, not on a heads-up spot; the offline and loading tests.
Android device check.

### Piece E: learning from the seat walk

Needs D, which records raise amounts. Per-seat counts recomputed from the session's recorded
hands, and the estimates above. The seat sheet shows an estimate beside the level set.

Order: A, B, C, D, then E; B2 after B and before D.

## Cuts

- **Multiway grid.** The full grid (every opponent count from 2 to 8, 55 bands, about 121,000
  numbers per hand) is cut to counts 2, 3, 4, 6 and 8 and the six-point band grid (about 20,000
  numbers per hand), because the full grid's sampled values would carry 0.2 to 1.7 pots of error.
  Nathaniel chose "Smaller grid, accurate" on the decision card of 2026-12-18 in the
  [B2 build thread](https://claude.ai/code/project/chan_01WHbjnAQZP6RiaeJ1FGq9k7?thread=cmsg_01WHbjnAQZP6RiaeJ1FGq9k77ipJBwU2TqLp2u1oiJPWxK);
  see "More than one opponent".

## Open points for the owner

Each point says what merging this plan decides when you leave it as it is.

1. The default settings in part 1's table come from the one published live sample found (Las
   Vegas $1/$2: 37% of hands played, 6% raised, raises to 5 blinds, few re-raises). Merging uses
   them until piece E's counts replace them at your table.
2. The three opponent after-flop policies are the planner's. Merging approves the method (fixed
   policies by board-relative class, the player's best response); piece B shows the tables and
   waits for you.
3. The Hands screen tiers (`src/hands/tiers.ts`, all-in win share plus a playability bonus) can
   disagree with the table answer for the same hand. Merging leaves the tiers as they are; a
   later piece can derive them from the same model.
4. No rake. Merging assumes a home game without rake.
5. Hand order: merging takes part 3's value against a random hand as the order every range uses,
   in three versions picked by `likesDraws`, computed once against the fixed reference profile
   and frozen in `orders.json`.
6. Side pots: merging means the chips of every branch are settled exactly, side pots included,
   but play after the flop with two or more contested pots is valued pot by pot, and those
   answers are marked "Rough: side pots not counted". Piece D reports how often that happens; if
   often, a later plan models that play.
7. Multiway ranges: merging means each opponent's range is projected onto one band and the opponents
   share an average band; spot kinds where piece B2's call-or-fold test finds that changes more than
   1 in 20 reference answers beyond two combined standard errors are marked "Rough: ranges
   simplified" rather than given more tables.

## Review of the first draft (2026-12-17)

An adversarial review built the first draft's after-flop game as a standalone simulation and ran
it. Its findings, and where this revision answers them:

- The first game had no real position: the player in position was worth less, and 4♣4♦ out of
  position was worth more than AA against a random hand. Answered by policies that see only
  their own cards (part 3) and by the sanity tests.
- The first draft's 4♣4♦ example (a line at 81 blinds) assumed three of a kind always wins and
  always gets paid. In the first game, against a top-12% raiser, deeper stacks made the call
  worse, because higher sets and completed draws took the stack. The example now says the line
  may not exist.
- Calling was priced by the share of the pot alone, so the share of hands that call did not fall
  as the raise grew, and an all-in got more calls than a 4-blind raise. Answered by one price
  for all sizes and a tolerance in blinds (part 2), with a test.
- Value was claimed to be linear in pot and stack, which fails once bets reach the stack.
  Answered by storing value per pot at seven depths (part 3, "Stack depth").
- Classes such as "two pair or better" ignored the board: on a paired board most hands are
  "two pair". Answered by board-relative classes.
- Smaller points: the check-down test ignored folds; trust as an exponent did nothing on hands a
  range excludes outright; opponents priced calls with their own pay-off share; counts pooled
  across seats ignored position; the big blind's free check counted as a call; contract changes
  were not listed; the seat sheet showed every setting. Each is answered in its section above.
- Piece F (the river range from the model) is gone: it needs after-flop actions the app does
  not record. It moves to the after-flop advice plan, which follows `after-flop.md`.
