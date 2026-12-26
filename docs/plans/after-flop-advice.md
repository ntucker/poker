# Plan: after-flop advice from the opponent model

Status: proposed 2026-12-18, revised 2026-12-25 after a review. Merging this file approves it.

Source: work queue item 34. `after-flop.md` and `opponent-model.md` both leave after-flop advice to
"the after-flop plan" (their "Not in this plan" sections). This is that plan. It starts from part 3
of `opponent-model.md` and the heads-up tables of its piece B (PR 27). Since it was first written,
`after-flop.md` pieces B and C (PRs 31 and 44), the binary table files (PR 35) and the multiway
tables of piece B2 (PR 45) have merged; the text below names the code as it is on main.

Also read: `GOALS.md` ("Show only what changes the decision"), `player-model.md` (decided: actions
change the evaluation only through a profile; the sequence of actions is evidence; presented hand
and consistency), `opponent-model.md` (ranges, trust, part 3's game), `after-flop.md` (the walk and
the spots that show "no chip, one line" today), and `advisor-and-outs.md` piece H (the river answer
this plan replaces).

## What changes for the player

Two examples first.

**Betting first.** Nathaniel holds K♠Q♠ in the big blind. Seat 3 limped, he checked, and the flop is
K♥7♥2♣. He is first to act. Today the Table tab shows no chip: "No advice yet for betting first".
With this plan the app plays the rest of the hand out against seat 3's range: the hands a limper
plays, then kept or dropped by what seat 3 did since. It values Check, and a bet at each size, and
names the one worth most: for example **Bet** with the line "Check if seat 3 folds a lot". Tap the
chip and the numbers are there: each action's value in blinds, and what seat 3 is likely to hold.

**A big bet on the river.** Seat 3 raised before the flop, bet the flop, checked the turn, and now
bets the pot on the river. Piece H's answer today reads seat 3's range from fixed shares: the top
30% of hands bet for value and a share of the bottom 30% bluff. With this plan the range comes from
seat 3's whole line: a raiser's hands, weighted by how likely each one is to bet the flop, check the
turn and bet big on the river. A hand that would have bet the turn loses weight; a draw that missed
keeps it. The line names the bluff share where the answer flips. For a hand that beats only bluffs,
a pot-sized bet needs the bettor to bluff more than 1 in 3 of these bets for a call to pay (b ÷ (P +
2b) = 1 ÷ 3). A hand that also beats some value bets needs fewer bluffs; the model finds that share
from the hand's real win share against each part of the range.

The screen keeps its shape: one action chip, one line that would change it, numbers one tap away.

## Not in this plan

- Recording shown cards at showdown. Learning how often a seat bluffs needs them; the walk does not
  record them. A later plan can add them.
- A defend screen of its own (idea from `ux-ideas-2026-12-16.md`, still open). This plan answers
  defense on the Table tab: a made hand facing a possible draw gets a bet size, and the line says
  when a draw would call it profitably (piece C, open point 1).
- Saved named players: seats stay anonymous for one session (`player-model.md`).
- A game-theory solver: the advice exploits each opponent's modeled play, as `player-model.md`'s
  adversarial stance asks.
- Pricing side pots: the side-pot rule of `after-flop.md` stands (no chip, one line).

## Design

### The spot

An answer after the flop starts from one **spot**:

- the player's two cards and the board (the walk asks for them, `after-flop.md`);
- the street, and the betting so far on it (first to act, facing a check, a bet or a raise);
- the pre-flop line (one of part 3's five) and the player's position;
- each opponent still in and their **range**: a weight for each of the 1,326 holdings (below);
- the depth: chips behind, in pots;
- the price: the pot as a multiple of the call, from the pot slider (`src/price/ui/PotSlider.tsx`
  and the pot steps of `src/price/price.ts`).

### Ranges through the hand

An opponent's range at the flop is its pre-flop range: the hands its settings play on its pre-flop
line (`opponent-model.md` part 1, from piece C). Each later action multiplies each holding's weight
by the chance that holding takes the action, as before the flop. The chance comes from the
opponent's after-flop policy (`afterFlop`: folds a lot, default, pays off a lot), read at the
holding's strength class and draw flag on that street's board. So "checked the turn" costs the
strong hands weight, since they bet more often, and "bet the flop, checked the turn" keeps the draws
that missed. This is `player-model.md`'s decided rule (the sequence of actions is evidence of
drawing versus holding the best hand) made into numbers.

- **Trust and the current read** work as before the flop (`opponent-model.md` part 1): a per-action
  mix between the action's likelihood and its average rate, the 2% floor, and the current read
  moving `tricky`. After-flop actions go through the same `Range.update`
  (`src/opponents/range.ts`); this plan supplies their likelihoods.
- **Cards come off in street order.** This plan adds one operation to `Range`: when a street's card
  is revealed, every holding that contains it drops to zero weight and the rest renormalize,
  whatever the trust, before that street's actions are applied. `Range.update` cannot do this: at
  zero trust it returns the range unchanged, and at full trust it floors a zero likelihood.
  Presented ranges follow the same steps (case B1).
- **Bet size is evidence.** The walk records a bet in `src/table/size.ts`'s buckets (Small: at most
  `SMALL_BET_MOST_OF_POT`, half the pot; Big; All-in). Part 3's policies bet one size (2/3 pot), so
  each opponent policy gains a split of its bets by size and class: strong hands and bluffs bet Big
  more often, medium hands and draws bet Small (open point 3). An All-in takes the Big share, with
  the risk rule applied at the whole stack, so it needs no third split. On the river, No to "More
  than half the pot?" moves it to the Small share for this hand's range only, and the risk rule
  still applies at the whole stack. A bet on a street reached by the row, with no bucket, takes the
  Big share, and the line says so.
- **Bluffing that depends on what the bet risks.** The share of the weakest class (the bottom half,
  no draw) that bets Big falls as the bet takes more of the bettor's chips: that chance times
  (1 − r × the share of the stack the bet risks), with r = ½ by default, so an all-in bluffs half as
  often as a bet that risks little (open point 4). The rule reads the amount the bettor announced
  and the bettor's own stack, never the chips the player can match or the game's single depth
  (cases C8 and C9). The chance taken off Big goes to Check, since a bluff not made is a check, not
  a Small bet. An observed check has no amount, so its replay takes the risk at the Big estimate
  (3/4 pot, capped at the stack). Piece B's calibration and replay tests pin the whole row, the
  All-in included (cases B2 and B3). This is Nathaniel's intent ("how likely they are to bluff given
  what they stand to lose"), and the formula is a proposal.
- **`bluffsBig` keeps its three levels and their meaning.** Piece H defined them as the share of
  bluffs in a big bettor's range: 10%, 22%, 40%. Piece B sets the weakest class's Big-bet chance at
  each level so that, averaged over reference river spots, the share of bluffs among Big river bets
  is those three numbers. The share in one spot then follows from the board and the line, rather
  than from piece H's fixed value and bluff shares (`VALUE_SHARE`, `BLUFF_POOL`), which retire. The
  setting moves the weakest class's Big-bet chance on every street, not only the river, so a
  different setting replays the whole line.

**Presented hand and consistency** (`player-model.md`, decided). The presented hand is the range a
default player would hold after the same actions; every opponent reads every other player this way
(`opponent-model.md` part 2). Consistency measures how well the line hangs together: each later
action keeps each holding's chance relative to the class most likely to take it, so a line a strong
hand takes at full rate keeps a consistency of 1. A raise before the flop, a check on a dry flop and
a big bet on a four-flush river scores low. Neither is a new input.

The detail shows the presented hand as up to three kinds of hand that make sense of the line (for
example "a flush or better 25%, a set or two pair 40%, a missed draw 35%"). The kinds do not
overlap: each holding counts once, in the strongest kind it fits, and whatever no named kind takes
shows as "other", so the shares total 100% (piece B tests this). Each kind is shown with the
player's win share against it, beside the consistency. The answer asks for the current read only
when a low consistency and a read would flip it.

Win shares on the flop and turn come from the spot evaluator's runouts (every turn and river card,
scored as `src/opponents/math/deals.ts` scores a showdown). On the river the caller scores each
holding with `scorer` (`src/postflop/range.ts`) and weights it by the range. It does not use
`holdingScores`, which sorts the scores and drops which holding each belongs to, or
`showdownAgainst`, which splits holdings by piece H's retiring `VALUE_SHARE` and `BLUFF_POOL`.

### Valuing each action

For each legal action, the value is what the player collects minus what the player puts in from now
on, played to the end of the hand:

- The opponent acts by its policy, priced as part 3 prices it (fold chances scale with the price of
  a capped bet). Its projected play keeps the trained Check/Bet row at 2/3 pot; the split of bets by
  size and the risk rule's move from Big to Check apply only to actions the walk observed, when they
  narrow the range. Piece B tests that distinction beside piece A's frozen-policy comparison (case
  B4).
- The player's later decisions follow the frozen policy of piece B (`player-policy.json`), at the
  stored depth nearest the spot's (a policy cannot be read between depths, as a value can). Only the
  decision in front of the player is chosen exactly, with the player's real cards against the
  weighted range. This matches how the stored tables were made, so a test can check one against the
  other (piece A).
- The deal is exact where it is cheap: every opponent holding with weight, every runout. Each
  holding's class on each board is computed once per board and kept for the street.
- It reuses `game.ts`'s street paths and values, started at the spot's place in the street rather
  than at the flop, and `FlopStrengths` for the classes. The stored tables (`valueAgainstRange`)
  price a hand class against a range at the flop; a spot needs the exact cards and the line so far,
  so it is computed, and the tables serve as its test.

**Bet sizes for the player.** A bet is tried at 1/3, 1/2, 2/3 and 1 pot; a raise at 3 times the bet.
All-in is tried only where it is no bigger than those: a bet when the stack behind is at most the
pot, a raise when it is at most 3 times the bet. Piece A gets the pot in blinds and drops every size
the betting rules forbid (`src/table/betting.ts`: at least the big blind, a raise at least the last
raise, except a short all-in) before it ranks the rest (case A1). Only the decision in front of the
player uses these sizes; every later bet keeps `BET_SIZES` (2/3 pot, raises to 3 times), the size
the policies were trained at. These limits are on what the answer recommends; an opponent's overbet
is still answered, as main answers it today (`src/postflop/decide.test.ts`).

Bigger bets are not tried because the model has no basis for how strong hands answer them, and that
guess alone would pick the answer. Example, on the river with the best possible hand, 10 pots
behind, against the default opponent's unnarrowed river range (classes 5%, 15%, 30%, 50%): a 2/3-pot
bet gets folds from 59% and is worth about 1.3 pots. Scaling folds by price to an all-in of 10 pots
(price 10/21 against 2/7, so folds times 1.67) leaves the top 20% of hands calling 94% of the time
and the next 30% calling 25%, so all-in is worth 3.6 pots and the model would shove every strong
hand. Whether players call a 10-pot shove with the top 20% of hands is exactly what no source
measures (`opponent-model.md` found no data on folds by bet size). Open point 5.

**Fold chances at other sizes.** An opponent's fold chance in its policy is for the 2/3-pot size; at
another size it scales with the price. `actionChance` in `src/opponents/math/policy.ts` already does
this below full size, and now does it above. One rule builds the row, for evaluation, replay,
learning and the flip search alike:

1. Blend the policies' base rows, when a learned mix has more than one (below).
2. Keep the raise chance.
3. Scale the fold chance by the price ratio, taken against the trained 2/3-pot size, and cap it at
   1 less the raise chance.
4. The call takes what is left. Where raising is closed, the call is credited with the raise chance
   too, and the fold cap stays the same.

The ratio does not come through `streetPaths` (which uses the size it is given as its own reference)
or `priceShare` (which caps the ratio at 1), and the trained game is unchanged. Piece A tests that
every row is non-negative and sums to 1, and checks the values too, since a row can sum to 1 and
still be wrong (cases A2 and A3).

**Naming the action.** The answer names the smallest size worth within 0.1 blinds of the best, as
before the flop, and never crosses the action boundary to do so. Piece H's cap stays as a stated
exception: when calling needs more than 20 times the call to break even (at exactly 20 it does not
apply), Call is ruled out whatever the price, in the flip search too. The cap only ever chose
between calling and folding, so Raise is still compared with Fold and can win
(`advisor-and-outs.md` made the cap policy; `src/postflop/decide.test.ts` tests it). Whether to
retire it is open point 14.

### The hand record

One record owns every fact about a hand. Everything else is recomputed from it by replaying the
hand, so correcting a fact corrects every answer that used it, on screen and in learning.

| Fact                                                                 | Saved from |
| -------------------------------------------------------------------- | ---------- |
| The actions, with their buckets                                      | today      |
| Each confirmed bet or raise amount, or confirmed price, as supplied  | piece C    |
| The exact chips left to call, when the player cannot cover the bet   | piece C    |
| The trust the player set on an action                                | piece C    |
| The player's two cards, and each board card in its street's own slot | piece E    |

Derived, never stored: the pot, prices and price ratios, stacks behind, whether raising is open (a
short all-in reopens it or not depending on the amounts, `src/table/betting.ts`), each range, and
the learned mix (cases E1 and E2).

- **What the player supplied is kept as supplied.** After an earlier bet is corrected, a price stays
  a price and the raise is recomputed from it; an amount stays an amount and the price is
  recomputed (case C14). What the betting rules no longer allow (a raise below the new minimum, or
  above the raiser's stack) is dropped, and that input is unknown again (case C15).
- **The saved hand beats a link** for the same hand at the same or an older revision; only an
  explicit edit replaces a saved fact (cases C10 and E3). Links to hands that were never walked work
  as today.
- **Confirmed facts outlive the turn.** They stay with the hand when the turn's page params clear,
  so the next street reuses them. Undoing an action removes what was saved on it.
- **A price in a link.** A confirmed price has its own param beside `pot`. `pot` alone reads as a
  rounded slider step when its value is on the slider grid, and as an exact price with no question
  when it is between steps, which today's river flow and `potOf` accept and keep exactly. Moving the
  slider clears the confirmation (case C13).
- **Board cards keep their streets.** Today a board tap drops the card and the next pick is appended
  (`src/table/ui/TableScreen.tsx`), so correcting the flop after the turn moves the turn onto the
  flop. From piece C, a tap empties that slot in place. Only a pick made from that slot (its picker
  names it, such as "flop card 3") fills it, and a card picked for a new street goes to that
  street's own slot. While a slot is empty, answers on its street and later ones are left out (case
  C16).

### When something is not known

Several inputs can be unknown or known only roughly: the price, the exact size of a bet, whether the
player can cover it, who bet, and who is still in. They all follow one rule.

**The rule.** Compute the answer for every value the input could still have. If all of them give the
same chip, show it and ask nothing. If they differ, ask, and show no model chip until the question
is settled. Facts already known are used first, so nothing is asked that they settle.

Example: bets of 42, 32 and 26 into 32 all show as 2 on the slider. In case C11 they give Fold, "it
depends who bet", and Call. So the app asks for the amount, and asks who bet only at 32.

One function applies the rule, and the chip, every flip and every question go through it. Piece B
builds it for amounts, and piece C adds the other inputs.

**What each input could be:**

- **A slider step** is every price that rounds to it, half a step either side, for bets and raises
  alike. The first step covers 1 up to 1.25. The step is first cut to its legal prices; when none is
  left it counts as unset, never as agreement.
- **An unset price or an amount saved only as a bucket** is every legal size the walk allows: inside
  the bucket, within the stack, consistent with the all-in flags, and leaving chips behind when the
  walk shows betting on a later street. Where the answer needs one number, such as the chips behind
  on a later street, it uses the estimates under Depth.
- **Coverage** is unknown until stacks are recorded (`opponent-model.md` piece D). A short call
  leaves the price unable to give the size of the bet, so both readings are tried. This is settled
  before the move, since the walk's Call all-in records the move and ends the advice.
- **A river All-in** is Small or Big. A confirmed amount settles it, and so does a price range
  wholly on one side of half the pot when the player covers the bet. Facing an opening shove, a
  price range wholly below 3 proves Big even for a short call, because the call alone is then over
  half the pot.
- **The bettor**, on a street reached by the row, is any seat that could have bet.

**The questions, in order,** each asked only while its answer can still change the chip:

1. "Only you two left?" (a street reached by the row)
2. "Can you cover the bet?"
3. "More than half the pot?" (a river All-in)
4. The amount, which refines the price inside its step
5. "Which seat bet?"

**Between the ends of a range.** A raise capped by the stack can win in the middle of a step and lose
at both ends (case C5), so checking the ends is not enough. Piece A returns the price regions where
the winning action and size stay the same: it splits at the stack limit and the fold caps, and
solves for where action values cross inside each part. A trusted bet's likelihood depends on its
amount, so the range moves inside a step too (case C7). Piece B therefore owns the search: it
supplies the range for each candidate amount and runs piece A's exact-amount values over the step.

**Flips follow the same rule.** The line is checked over every value too, since the chip can hold
across a step while the setting that flips it varies.

- When the line would differ within a step, the chip stays and the line offers to refine the price
  before it names or saves a setting. After that it names only the change a tap produces (case C6).
- A change that splits Small from Big, or covered from short, asks that question before naming or
  saving it (case C4).
- With the bettor unknown, a change that applies to every seat (price, depth) names its chip when all
  seats still agree after it. When they split it is still offered, as "At a pot of 6 the answer
  depends on which seat bet", and its tap asks the questions above in order. The search does not
  stop at a split: the line names the nearest change where every seat agrees and adds the split
  before it (case C12).
- A change to one seat's setting is offered as "Set which seat bet". It opens "Which seat bet?",
  saves nothing before the pick, and then offers that bettor's flip (case C17). The guard in
  `river.ts` that refuses to save a habit with no named bettor stays.

### Depth and raise sizes

Values need the chips behind in pots. Once `opponent-model.md` piece D records pre-flop amounts and
stacks, the depth at the flop is exact. Until then depth is a factor whose default is 100 blinds
behind (the reference stack of `opponent-model.md`) over the flop pot the walk's pre-flop line
implies: 30 to 40 pots in an unraised pot, about 7 after a raise to 6 blinds that one seat calls and
the blinds fold (open point 10). When depth flips the answer, the line names the assumption ("Call if
stacks are under 4 pots") and the depth question lets the player correct it.

**Estimates.** Later bets are buckets, so a Small bet counts as 1/3 of the pot and a Big one as 3/4
(open point 10). A raise that is not all-in is saved without a size (`src/table/hand.ts`), so it
counts as 3 times the bet it raised, the game's raise size, on every street. A set price or a
confirmed amount replaces the estimate. The estimate matters: with 12 blinds in the pot and 96
behind, "bet 4, raise to 8, call" leaves 3.1 pots for the turn and "raise to 24" leaves 1.2.

**A raise from its price.** The price m is the pot already in the middle over the call
(`src/price/price.ts`). With M the middle just before the raiser adds chips, a the raiser's earlier
contribution this street and h the player's, a fully covered raise to R with nothing added after it
is priced m = (M + R − a) ÷ (R − h), so

    R = (m·h + M − a) ÷ (m − 1)

with no finite raise at a price of 1. M counts every contribution the walk records this street,
including those of seats that folded since. Later contributions add to M, and chips a short call
cannot match come back before pricing (cases A4 to A6).

### Time

Measured on a 2026-12-18 container with the repo's `FlopStrengths`: building every holding's class
for one flop and all its turns and rivers takes 0.2 s with a JIT and 1.55 s without one
(`node --jitless`, the nearest stand-in for Hermes on Android). Scoring a turn spot's 46 river boards takes
35 ms without a JIT. So the turn and river are cheap; the flop is over a phone's budget if done
exactly. The target is 300 ms per answer on Android, off the render path (open point 12). The board
is known before the player's turn, so the build can start when the flop is entered.

On the flop, if the exact build is over the budget on a device, piece A deals a seeded sample of turn
cards, each with all its rivers, and measures how often the action or size changes against the exact
answer on reference spots; more than 1 in 20 adds "Rough: runouts sampled" to the line.

Draw flags are not sampled: a flop draw flag counts the turn cards that lift a holding into the draw
class, so piece A classes every holding on every turn before sampling (cheap next to the rivers).
Each holding's flag counts the 47 turns its own two cards leave of the 49 off the board, as
`FlopStrengths` counts them. It never removes the player's cards, which would leak the player's hand
into the opponent's play (case A7). Both hands' cards are removed only from the runouts dealt.

Evaluations can finish out of order, so the screen shows a result only for the current complete
input: cards, board, betting, price, seat settings, and the answers to its questions. The slider and
those answers can change without a new hand revision (`src/table/ui/tableParams.ts`), so piece C
tests an earlier evaluation that finishes after the slider moves, a question is answered or the
board changes.

### What the answer shows

Every spot `after-flop.md` leaves with "no chip, one line" gets an answer when only two players are
in, except a raise over a raise: betting first (Check or Bet, and how much), a made hand facing a
bet, a raise faced on any street (a raise over a bet), and a small bet on the river. This replaces
`after-flop.md`'s no-chip rule for those spots, as its open point 4 expected. The river answer for a
big bet moves to the model.

- **Chip**: the action worth most (Check, Bet, Fold, Call, Raise), and the size for Bet and Raise.
  The size is in blinds ("Bet 12"), since `ux-principle.md` keeps pot fractions out of headlines;
  the detail adds the bucket and the fraction ("Big, about the pot"). Where the blind total varies
  across a price step while the verdict holds, the chip says "Raise to 3 times" until the bet is
  known: the verdict compares the 3-times size, not a blind total. An all-in, fixed in blinds, says
  its amount (case C18).
- **One line**: the first factor that flips the action or size, in the order of the next section. A
  factor that flips nothing is dimmed, as `decisionOf` does today.
- **Reading a draw** (`GOALS.md`, goal 2, defense): when the opponent's range holds draws and the
  bet size flips on them, the line says so with the actual sizes, since 1/3 and 1/2 pot are both
  Small: "Bet 12: a flush draw calls 4 profitably" (amounts in blinds, fractions in the detail). The
  kind of draw comes from the cards (straight or flush outs), not the policy's draw flag, which
  marks other hands too (case C19).
- **Numbers, one tap away**: each action's value in blinds, the presented hand with its kinds and
  consistency, the outs count and its price when the player has a draw.
- **Draws facing a bet.** `after-flop.md` piece C answers these from the outs price alone. The model
  also counts what happens later (a raise behind, being paid when the draw hits, folding out the
  bettor with a raise). The model's chip leads, and the line keeps the outs price, so the ballpark
  of goal 2 stays on screen: "9 outs: call at a pot of about 4 times your call" (the rounded rule of
  `ux-principle.md`, 38 ÷ 9). An instruction to act names the first payable slider step, as
  `DrawPrice` does (`decideDraw` folds at exactly 4 times and calls at 4.5). When the model's action
  differs from that price, the line says why instead: "Call: 9 outs need about 4 times, but seat 3
  pays off when the flush comes" (open point 6). It says so only on the side of a price step where
  the two disagree (case C20). The outs price and its words come from the helpers main's draw answer
  already uses (`DrawPrice` in `src/outs/ui/DrawPrice.tsx`, the words in
  `src/outs/ui/handWording.ts`, `multipleNeeded` in `src/price/price.ts`).
- **A raise over a raise** keeps what main shows today until a later piece extends the game (open
  point 9), since part 3's game allows one raise a street (`src/opponents/math/policy.ts`): on the
  flop and turn a draw keeps the outs answer (`spotOf` sends every owed flop or turn spot there),
  and other spots keep no chip and one line. For later streets, a seat that re-raised is weighted by
  its policy's chance of raising a bet (`facingBet`'s raise), the strongest action the policy has,
  not by the bet it made first. That is for narrowing only: piece E does not learn from a re-raise,
  since the trained row facing a raise has no raise to credit it to, and tests the skip.
- **Three or more players in**: until piece D, every spot keeps what main shows today. A draw on the
  flop or turn keeps the outs answer (main answers it with any number of players,
  `src/postflop/spot.ts`); the other spots keep no chip and one line.

### What can flip the answer

`decisionOf` tries only the factors it is given, so every input that built the range or the projected
play is one, whenever the player acts: facing a bet, checked to or acting first. The order picks
which flip leads.

1. **`bluffsBig`** of each seat whose setting can change the replay.
2. **The opponent's `afterFlop` level.** The factor is the level the player sets. Once piece E
   learns, each other setting is tried by recomputing the learned mix with that setting as the
   prior, never by trying a raw level (case E4).
3. **The price.**
4. **The depth.**
5. **The seat's pre-flop settings** that built its starting range: `raises` today, the opponent-model
   settings once they land (case C21).
6. **The trust in each action observed this hand** (believe it, unsure, doubt it, as before the
   flop), each tried alone with every other action's trust held: "Bet 10 if unsure about the turn
   bet". Tapping saves that trust on that action in the hand record (case C22).
7. **The current read.**

A tap must give exactly the action and size the line names. So each setting is tried by replaying
the whole line, earlier Big bets included, since they change who is left by the river.

**`bluffsBig` is said as a share where that is true.** The search runs from the current setting toward
the nearest of its three settings with a different chip, and the line names that chip (`decisionOf`
saves the verdict and input at the next setting): "Raise if seat 3 bluffs often". Where moving the
bluff share of the bet being faced, on whatever street, reaches the same chip as that setting's
replay, the line gives the share where the chip turns: "Call if seat 3 bluffs more than 1 in 4 of
these bets". The share is found by comparing every action and size again at each share, exactly as
the chip is chosen, not by the bluff-catcher formula, since Raise can win below where a call breaks
even. Otherwise the line names the setting with no share: "Call if seat 3 bluffs often". A share no
setting reaches is no flip. Where the winner changes more than once between two settings, the line
names the reachable verdict and the detail shows the interval between (cases C23 to C26).

### A street reached by the row

With no walk, neither the pre-flop line nor who is still in is known; the row gives only the street
(`rowDrawBet` in `src/postflop/spot.ts`). The model answers only heads-up, so it asks the river's
question "Only you two left?" (`RiverBet.tsx`), and only when the model's answer differs from what
main shows there today. On a two-seat table the opponent is already known, as `river.ts` treats it
today, so neither that question nor "Which seat bet?" is asked.

- **Yes** gets the model's answer against one opponent whose range is the pre-flop range of a raise
  and one call (part 3's `raisedAndCalled`, the most common heads-up line), narrowed only by the bet
  faced. The line says "Assumes a raise and a call before the flop, and no earlier bets" (open point
  7).
- **No, or no answer,** keeps what main shows: on the flop and turn the outs answer for a draw,
  otherwise no chip; on the river, where main already asks this question, No keeps the more-players
  line and no answer keeps no call or fold.

The policies tell positions apart (`POSITIONS` in `src/opponents/math/afterFlop.ts`), so the answer
needs one (case C27). It comes from the bettor's seat and the button (`postflopOrder` in
`src/table/order.ts`; the helpers in `position.ts` use the pre-flop order, which reverses the two
seats heads-up). When the bettor is unknown, the rule above decides whether to ask. Until the player
picks a seat, a draw on the flop or turn keeps the outs answer, and the river shows no chip: piece
H's range, which main uses for an unknown bettor today, retires with piece C (open point 13). Today
`RiverBet` renders the panel that holds "Which seat bet?" only when there is an answer, so hiding the
chip must not hide the seat picker (case C11).

### Learning how a seat plays after the flop

`after-flop.md` leaves this to the model plan. From the session's walked hands, each seat's answers
to bets after the flop (fold, call, raise) are counted, recomputed from the hands every time as
`opponent-model.md` piece E counts pre-flop actions. "More than half the pot?" never changes what is
learned, since only answers to bets count. `bluffsBig` is not learned, since the walk does not record
shown cards.

- **The mix** is a point t on the line from `foldsALot` (0) through `default` (1) to `paysOff` (2),
  each point blending its two neighbouring levels.
- **Each observed answer** counts by its own chance at its own spot (class, street, bet or raise,
  price) under the blend at t, for a seat holding its usual range. So a spot where every level
  answers alike leaves t where it was, and tied levels need no special case. A call where raising was
  closed counts with the call and the raise chance together, the likelihood the policy uses
  (`creditedActions` in `src/opponents/math/policy.ts`). An answer every level gives no chance is
  skipped rather than zeroing the posterior, and the PR logs how often that happens.
- **The prior** is flat on 0 to 2, plus 20 answers (open point 11) at a fixed reference spot that
  does not depend on what was observed: facing a 2/3-pot flop bet, holding the seat's usual range,
  averaged over all flops (three constants per level, computed once with the tables). They are
  spread over the actions by the set level's chances there.
- **The result** is the posterior's highest point, so with no evidence it is exactly the set level,
  as today (case E5). The answer blends the three policies' base rows at that point before the price
  scales them; the order matters at the fold cap (case E6).

## Where each choice comes from

"His words" means Nathaniel's own message or a plan line marked decided by him; "Claude" means a
planner's proposal.

| Choice                                                                           | Source                                                                                                 |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Advice on every street of the walk                                               | His words, 2026-12-10 (record every stage) and 2026-12-17 (the Table tab should go on after the flop)  |
| Opponents modeled as numbers, including play after the flop                      | His words, 2026-12-17: "real ideas that mean things computationally not just words"                    |
| Actions change a range only through the seat's profile; the sequence is evidence | His words (`player-model.md`, decided)                                                                 |
| Consider the presented hand, its consistency, and a few hands that fit the line  | His words (`player-model.md`, decided)                                                                 |
| How presented hand and consistency are computed                                  | Claude (this plan; `player-model.md`'s working design had another wording)                             |
| Current read for one hand                                                        | His words (`player-model.md`, decided)                                                                 |
| Per-action trust                                                                 | His intent (`player-model.md`, additions, not approved there); numbers approved in `opponent-model.md` |
| Bluffing depends on what the bet risks                                           | His intent (`player-model.md`, additions); the formula is Claude's (open point 4)                      |
| Exploit each opponent; no balanced strategy                                      | His intent (`player-model.md`, additions)                                                              |
| One chip, one line; ask only what flips the answer                               | His words (`ux-principle.md`, `GOALS.md`)                                                              |
| Bucketed bet sizes plus the pot slider                                           | Claude, approved by merging `after-flop.md` (its open point 3)                                         |
| Heads-up first, multiway after `opponent-model.md` piece B2                      | Claude (`after-flop.md`, merged)                                                                       |
| Defense answered on the Table tab, not a separate screen                         | Claude (open point 1); goal 2 itself is his words                                                      |
| Exact current decision, frozen policy for later decisions                        | Claude (open point 2)                                                                                  |
| Bets split Small and Big by class                                                | Claude (open point 3)                                                                                  |
| Fold chances scale with the price at every size                                  | Claude (open point 5)                                                                                  |
| `bluffsBig` levels calibrated to piece H's 10%, 22%, 40%                         | Claude: keeps the meaning he approved in piece H                                                       |
| The model leads for draws; the line keeps the outs price                         | Claude (open point 6)                                                                                  |
| Unwalked streets: heads-up asked; a raise and a call, no earlier bets assumed    | Claude (open point 7)                                                                                  |
| No model answer after a raise over a raise; today's answer stays                 | Claude (open point 9)                                                                                  |
| `afterFlop` level learned from answers to bets                                   | Claude (open point 8)                                                                                  |
| All-in takes the Big share; unwalked bets take Big                               | Claude (open point 3)                                                                                  |
| No player bet bigger than the pot (raise bigger than 3 times)                    | Claude (open point 5)                                                                                  |
| Default depth, and a Small bet as 1/3 and a Big one as 3/4 of the pot            | Claude (open point 10)                                                                                 |
| The set `afterFlop` level counts as 20 answers                                   | Claude (open point 11)                                                                                 |
| 300 ms per answer on Android                                                     | Claude (open point 12)                                                                                 |
| Multiway keeps today's answers until piece D                                     | Claude; keeps what he approved in `after-flop.md`                                                      |

## Pieces

Each piece is one PR that passes `yarn check` and the layout test, with unit tests beside the code.
Tests use seeded randomness and cases with exact answers. Each piece also passes its cases under
"Test cases"; those marked "reload" go through page-param normalization
(`src/table/ui/tableParams.ts`) and a cold reload.

### Piece A: the spot evaluator

Needs `opponent-model.md` piece B (PR 27) and the binary table files (PR 35), both merged.
`src/opponents/math/spot.ts`: the value of each legal action at a heads-up spot, given the cards,
the board, the betting on the street, the line, position, depth and the opponent's range weights;
and the price regions where the winner stays the same. It reuses `game.ts` (started mid-street rather
than at the flop) and `FlopStrengths`. No screen change.

Tests, beside cases A1 to A9:

- chips collected equal chips put in;
- on the river with the opponent checking, the value of a bet equals exact arithmetic over the range;
- averaged over flops with part 3's reference ranges, with the first decision also taken from the
  frozen policy (as the tables were made), the value matches the hand's table in `flop/<hand>.bin`
  (read through `getAfterFlopTable`) within the dealing noise piece B reported;
- with the first decision chosen from the real cards, the value is never lower than that.

The last two compare the raw best value, before the 0.1-blind preference for a smaller size, since
the size shown can rightly earn a little less than the frozen choice; the preference has its own
test.

Spikes, in the PR description: time per answer on Android for flop, turn and river (Remote Control
device check); the flop sample if needed, with its flip rate; and on turn spots, where it is cheap,
how often the frozen-policy answer differs from choosing every later decision exactly.

### Piece B: ranges through the hand

Needs A and `opponent-model.md` piece C (each seat's pre-flop range from its settings).
`src/opponents/afterFlopRange.ts`: narrowing by after-flop actions with trust and the floor, the
Small and Big split, the risk rule, `bluffsBig` calibrated to piece H's shares, presented hand and
consistency, and the search over the amounts a price could mean. **This PR waits for the owner**: its
description prints the split tables, the calibrated `bluffsBig` chances, and five worked lines
(including the two examples above) with the range's kinds after each action.

### Piece C: answers on the Table tab, heads-up

Needs B; `after-flop.md` pieces B and C (PRs 31 and 44) have merged. The answers above in every
heads-up spot, the questions, and the hand record's amounts, trust and card slots; piece H's range
constants retire, and its tests move to the model with the expected changes listed.

Once `opponent-model.md` piece D records stacks (the walk cannot know the player's own stack until
then, `after-flop.md`), it also fixes main's outs price where the player's own call would be all-in
for less than the bet and two or more other seats contest the rest. The price then counts only the
chips the player can win: the middle before the bet plus a matching share of each bet, including
chips the player already put in this street. A call known to be all-in sees every card to come, so
on the flop the price is for both cards, and that number of cards carries through piece D's fallback
too. Until then main's answer stands, and the slider lets the player set the price (cases C28 to
C31).

**This PR waits for the owner**, because it changes answers: its description lists, for about 30
reference spots across the streets, the old answer, the new one, and the number that decides it.
Screenshots of betting first, a made hand facing a bet, and the river, light and dark. Android
device check of answer time.

### Piece D: three or more players

Needs C and `opponent-model.md` piece B2 (PR 45, merged). B2's stored multiway tables cannot answer
a spot: they hold a starting hand's value at the flop, averaged over flops, against opponents in a
band of the hand order, and know nothing of the board or the betting so far. What piece D reuses
from B2 is its game: `src/opponents/math/multiway.ts` plays a fixed flop with each opponent's holding
drawn from its own per-holding weights (`multiwayDeals.ts`), every seat on its policy, and the
player's later decisions on B2's trained `multiway-policy.json`. Piece D starts that game at the
spot's place in the street, with each opponent's range narrowed as in piece B, and values each
action over seeded sampled deals.

- **Joint deals.** The deals must follow the ranges jointly: B2's dealer redraws only the seat whose
  cards collide, which biases the deal when ranges share cards (case D1). Piece D keeps the
  sequential draw but weights each deal so that each legal combination counts by the product of its
  range weights: a seat drawn from the holdings the earlier seats leave free carries a factor of the
  weight those free holdings total. That corrects the bias without rejecting deals (`player-model.md`
  rules out rejection sampling). Narrow ranges are enumerated instead.
- **Every opponent count has a policy.** `multiway-policy.json` holds 2, 3, 4, 6 and 8 opponents and
  none for 5 or 7, and policies cannot be read between counts as values can (at `raisedAndCalled`,
  first to act, depth 8, the turn's `c3draw` facing a bet calls at 4 opponents and folds at 6). So
  piece D trains the 5 and 7 policies with B2's script (raising `AFTER_FLOP_VERSION`) and keeps every
  real opponent in the deal.
- **No side pots,** including ones a candidate action would create. Before comparing actions, piece D
  checks each seat's chips behind. If any reachable answer leaves a side pot that two or more seats
  contest, it names no model chip, rather than dropping that bet and naming another action. The spot
  keeps exactly what main shows for it today: the side-pot line on a flop or turn call when a seat is
  already all-in; the outs answer for a draw on a flop or turn call when none is (that answer is
  about calling now, and calling now keeps one pot; where the player's own short call splits it,
  piece C's price applies); and the betting-first or more-players line when betting first or on the
  river, all-in seat or not. This needs each seat's stack, which `opponent-model.md` piece D records.
  Until then a seat the walk marks all-in is taken to have nothing behind (main's guard already gives
  such a spot the side-pot line, `src/postflop/spot.ts`), every other seat is taken to cover the
  depth, and the PR lists the full check as waiting on recorded stacks (cases D2 and D3).
- **Stable or silent.** It measures on a device, at 2 to 8 opponents, the time per answer and how
  often the action changes between two seeds: two distinct named streams of `seededRandom` (two bare
  seeds gave identical draws in a reviewer's run), with a bounded number of deals. Where an answer
  cannot be both within the 300 ms budget and stable between seeds, the spot keeps what main shows
  today (the outs answer for a draw, otherwise no chip and one line) and the PR lists those spot
  kinds.

Tests, beside its cases: an exact two-opponent reference by enumeration, and the seed check.

### Piece E: learning after-flop play from the walk

Needs C and `opponent-model.md` piece E (its recompute-from-the-session counting). The counts and the
mix of policies above, and the cards in the hand record: today they live in page params, and an
Android restart drops them.

Piece E saves one card history with the hand, replaced whenever the player corrects a card, and a
record per answer to a bet after the flop: the street and the situation (bet or raise faced). Each
answer reads the board up to its own street from that one history, so a corrected flop retrains
every answer in the hand. The seat's range before the answer is recomputed as piece B narrows it, so
no shown cards are needed. An answer whose board was never entered (the walk can go on after the
player folds without one), and every hand saved before piece E, adds no record and is skipped. The
seat sheet shows the learned level only when it flips an answer.

Tests, beside its cases (reload): the weights are unchanged through New hand and a cold reload, and
undoing an answer removes its record.

Order: A, B, C, then D and E, which do not depend on each other.

## Open points for the owner

Each point says what merging this plan decides when you leave it as it is.

1. **Defense on the Table tab.** Reading an opponent's draw (goal 2) is answered on the Table tab: a
   bet size, and a line when a draw would call it profitably. `advisor-and-outs.md` had tied this to
   a separate defend screen, which stays an open idea. Merging accepts the Table tab answer and
   leaves the screen open.
2. **Later decisions follow the trained policy.** Only the decision in front of you is chosen with
   your exact cards; later streets follow piece B's policy, which sees only your hand's class.
   Choosing every later decision exactly is slower; piece A measures how often it changes the answer
   on the turn. Merging takes the policy.
3. **Bet sizes carry meaning.** Opponents' bets split into Small and Big by class, with planner
   values; an All-in counts as Big, or Small on the river when you answer No to "More than half the
   pot?" (asked only when it would change the action). A bet on a street reached by the row, with no
   bucket, counts as Big. Piece B shows them and waits for you. Merging approves the method.
4. **Bluffing falls with risk.** An all-in bluffs half as often as a small-risk bet (r = ½). No data
   was found for this; it stays a setting piece B prints. Merging approves the rule and r = ½.
5. **Bet sizes the answer can name.** You get Bet at 1/3, 1/2, 2/3 or 1 pot and Raise to 3 times;
   all-in only when it is no bigger than those. Opponents' folds scale with the price within that
   range. Bigger bets would need a guess at how strong hands answer an overbet, and that guess
   picks the answer: scaled folds make all-in worth 3.6 pots against about 1.3 for 2/3 pot with the
   best hand 10 pots deep (see "Bet sizes for the player"). The other way is to try all-in at any
   depth with folds scaled by price, which would tell you to shove most strong hands. Merging takes
   the limit.
6. **The model leads for draws.** A draw facing a bet gets the model's chip, and the line keeps the
   outs price (or says why the model departs from it). The other way keeps the outs chip and ignores
   what happens after the next card. Merging lets the model lead.
7. **Streets reached by the row** get the model's answer only when you say only two of you are left
   (asked only when it changes the answer, and never on a two-seat table, where the one opponent is known as today), and then assume a raise and a call before the flop and
   no earlier bets, and say so. Otherwise they keep today's answer. Merging accepts that.
8. **Learning after-flop play** reads only answers to bets, since shown cards are not recorded.
   Merging accepts that.
9. **A raise over a raise** after the flop gets no model answer yet, because part 3's game allows
   one raise a street. It keeps what main shows: the outs answer for a draw on the flop and turn,
   otherwise no chip. Extending the game to more raises would retrain the stored policy. Merging
   accepts the gap; nothing shown today is removed.
10. **Depth and bet sizes until amounts are recorded.** Before `opponent-model.md` piece D records
    pre-flop amounts, depth defaults to 100 blinds over the flop pot of the pre-flop line (30 to 40
    pots unraised, about 7 after a called raise), asked only when it flips the answer. A Small bet
    counts as 1/3 of the pot and a Big one as 3/4 unless you set the slider. Merging approves these
    defaults.
11. **How fast learning moves.** The `afterFlop` level you set counts as 20 answers at a fixed reference spot. How much each real answer counts depends on how much the levels disagree at its spot: 20 answers where the levels differ as much as at the reference weigh as much as your setting, and answers where every level acts alike weigh nothing. Merging approves 20.
12. **Time per answer.** 300 ms on Android, off the render path; over it, the flop samples turn
    cards (piece A) and multiway spots keep today's answers (piece D). Merging approves the budget.
13. **River from the row, bettor not named.** Today, after "Only you two left?" Yes and once the price
    is set, the river shows piece H's chip before you pick which seat bet (with no price it shows a
    threshold note). Piece H's range retires with piece C, so the model
    shows a chip only when every seat that could have bet gives the same one, and otherwise asks
    "Which seat bet?" first. Decided: Nathaniel chose asking which seat bet first (decision card,
    Dec 25), a cut recorded under Cuts.

14. **The 20-call cap.** Piece H folds rather than calls whenever a call needs more than 20 times the call to break even, whatever the price, by your approved rule; the plan keeps that for Call only, so a profitable raise still shows. The model would call some of those: at a 4% win
    share a call needs 24 times, and at a price of 25 it earns 0.04 calls. Merging keeps the cap; the
    other way retires it and replaces its test with that case.

## Cuts

One, approved by Nathaniel on Dec 25 (open point 13): on the river from the row, after Yes to "Only
you two left?" and before a seat is picked, main shows piece H's chip once the price is set. The plan
shows one only when every seat that could have bet agrees, and otherwise asks which seat bet.

Nothing else is cut:

- Every spot `after-flop.md` and `opponent-model.md` sent here is answered: betting first, a made hand
  facing a bet, a raise faced, the river range from the model, ranges narrowed by earlier streets,
  and bluffing by risk; presented hand and consistency; learning after-flop play; reading an
  opponent's draw (goal 2), on the Table tab.
- The defend screen keeps the status it has today: deferred, as `advisor-and-outs.md` left it when he
  merged that plan (PR 11). Open point 1 proposes the Table tab answer for reading a draw meanwhile.
- Three or more players come in piece D. Until then every multiway spot keeps what main shows,
  including the outs answer for a draw on the flop and turn; after it, a spot where only a possible
  answer would create a side pot keeps main's answer too.
- Shown cards at showdown were never asked for.
- The answer does not recommend a bet bigger than the pot (open point 5), which it never did; an
  opponent's overbet is still answered, as today.
- A raise over a raise gets no model answer, since the game cannot play it yet, but keeps what main
  shows today (open point 9).

## Test cases

Worked hands, most of them from reviews, that pin the rules above. Merging approves the rules; these
show what each must do, and the piece in the id tests it. Unless a case says otherwise, amounts and
values are in blinds, "behind" is each player's stack, ranges are what the opponent holds, and the
**4♠3♠ river** is 4♠3♠ on K♥7♥2♣4♦9♠ against one known bettor, where Q♠J♦ is the bluff the player beats
and K♠K♦ and 7♠6♠ beat the player.

### Piece A

- **A1. Illegal sizes go first.** K♠K♦ on K♥7♥2♣4♦9♠ in a limped two-blind pot, checked to the player,
  against only Q♠J♦ in the default policy's class 3. Ranking first names 1/3 pot, 2/3 of a blind.
  Expect 1/2 pot, worth 2.213 against 2 for a pot-sized bet.
- **A2. No negative chance.** A bet of 30 into a three-way pot of 3 (price ratio 5/3) against
  `foldsALot`'s `c3draw` row of 0.60, 0.37 and 0.03. Expect fold 0.97, call 0, raise 0.03; capping
  the fold at 1 alone leaves the call at −0.03, which `Range.update` refuses. With raising closed,
  the call's likelihood is 0.03, not 0. Run open and closed, through replay and learning (pieces B
  and E too).
- **A3. A pot bet.** The price ratio is 7/6, and all of the default class 3 folds. Fed to today's
  `actionChance` unchanged, 7/6 gives a fold of 1.05 and a call of −0.05.
- **A4. A raise from its price, heads-up all street** (M = P + b, a = 0, h = b). With P = 12 and b = 4,
  a raise to 8 is a price of 6 and a raise to 24 a price of 2; both come back.
- **A5. A street that became heads-up.** Three seats, 12 in the middle; seat 2 bets 4, seat 0 calls,
  seat 1 raises to 10, seat 2 folds. Seat 0 faces 6 into 30, a price of 5; M = 20, a = 0, h = 4 give
  back 10, where the two-seat formula gives 9. Piece C repeats A4 and A5 through the walk and a
  reload.
- **A6. Estimates stay legal.** With 10 behind, "bet 4, raise to 8, call" followed by turn betting
  cannot be a raise to 12.
- **A7. Draw flags ignore the player's cards.** With A♥Q♥ on K♥7♥2♣, 9♥8♥ keeps its 9 qualifying turns;
  removing the player's cards would give 7, under the cutoff of 8.
- **A8. Three actions, one flip line.** The 4♠3♠ river facing 2/3 pot, value 40% K♠K♦ and 60% 7♠6♠. At
  22% bluffs Raise is +0.102 pots and Call −0.153, so the chip and the line agree.
- **A9. The nuts never folds on the river,** though it can earlier: on 5♣6♣7♦, 8♥9♥ facing a shove of 30
  into 12 from 8♣9♣ ties 630 runouts of 990 and loses 360, so it folds.

### Piece B

- **B1. Cards come off in street order.** Q♠J♦ on K♥7♥2♣ 7♠ 2♥ against a uniform range and the default policy: a called 2/3-pot flop bet with raising open at half trust, a checked turn, then 14 all-in into 63 on the river, the opponent's turn check and river bet at zero trust. Call, 15.48% against
  the 15.39% needed. Starting with the whole final board removed changes the average rates that
  half-trusted earlier actions mix with, and gives 15.22%, Fold. Live play and a reload give the
  same range, and a blocked holding has zero weight at every trust.
- **B2. An observed check takes the risk rule.** 12 in the pot and 12 behind, class 3's first-to-act
  row with a .06 Big split: a check likelihood of .9225, risking 9, against .90 without the transfer,
  beside the unchanged projected row.
- **B3. The chance off Big goes to Check.** A♣Q♦ facing 4 into 12 on the river calls when it goes to
  Small and folds when it goes to Check.
- **B4. Projected play keeps the trained row.** Q♣J♦ first on the river against 52.2% 8♣6♠ and 47.8%
  K♠K♦ bets 4 for 5.125 over Check's 5.011; with the risk-adjusted row it would check.

### Piece C: unknown inputs

- **C1. Can you cover the bet?** (reload) C7's river (32 in the pot, 100 behind the bettor, its starting range, full trust) with the player 24 behind: bets of 24 and 48 both
  cost 24 at a price of 56/24, nearest the 2.5 step, and give Call at +1.355 and −1.113. The covered
  reading alone calls across the step. Test both answers at the exact price and at the step, with the
  player still to act. Control: the readings agree and nothing extra is asked.
- **C2. The price can settle the bucket.** An opening river shove into 12, with C4's chances at unsure.
  At the 2 step a call is at least 9.6, so it is Big with coverage unknown and no question: 52% Q♠J♦
  and 48% K♠K♦ folds throughout the step, and would call as Small. Also 3, which straddles the
  boundary, with 40% Q♠J♦, and 4 with 32% and a possible short call. A covered shove of 4 into 12 is
  Small with no question.
- **C3. Asking a raise's amount.** 12 in a river pot and 96 behind; check, bet 4, raise.
  - A raise to 88 is a price of 1.238, nearest the 1 step. Read as the 1.5 step it would be a raise to
    44, and at a 42% win share Call goes from −5.04 to +2.
  - Raises to 88 and 92 both round to 1. At a 44.8% win share they give Call +0.224 and −0.192, so the
    amount is asked. At 42% every raise in the step folds and nothing is asked. Test from a tap and
    from a saved link, with the corrected amount surviving a reload; piece A tests the price interval.
- **C4. More than half the pot?** (reload) The 4♠3♠ river facing an all-in, 32% Q♠J♦ and 68% K♠K♦ before
  it, Small/Big chances .04/.06 and .15/.40, Call worth 20 × the Q♠J♦ weight − 4. At doubt both call
  at +2.40; at unsure Big folds at −0.459 and Small calls at +0.315; at believe both fold. So from
  doubt the line cannot promise "Fold if unsure" without the question. Test both paths through a tap,
  with no trust written before the answer.
- **C5. The middle of a step.** (reload) The 4♠3♠ river, 12 in the pot and 54 behind, 36% Q♠J♦, 32% 7♠6♠
  and 32% K♠K♦, zero trust in the bet. Bets of 17, 24, 30 and 47 all save the 1.5 step. Fold wins at
  17, 24 and 47; an all-in raise to 54 wins at 30, +0.194. Raise wins for bets from about 26.28 to
  32.84. Test 24, 30 and 47 through a slider tap.
- **C6. The flip varies inside a step.** C5 with the bettor set to `paysOff`: Fold wins across the
  step, but `foldsALot` flips it to Raise at 24, `default` at 30, and nothing at 47. Test the setting
  offered, the chip after the tap, and that nothing is written at 47.
- **C7. The range moves inside a step.** (reload) The 4♠3♠ river, bettor first, 32 in the pot and 100
  behind, 72.5% Q♠J♦ and 27.5% K♠K♦ before the bet, Big chances of 8% and 40% before risk, full trust.
  - A bet of 26 leaves 31.447% Q♠J♦ and calls at +0.416; a bet of 32 leaves 30.696% and folds. Both save
    the 2 step, and weights frozen at 32 would fold across it. The step asks to refine, and both
    answers return after confirming.
  - Control: start from 30.696% with zero trust in the bet, so the range stays fixed and Fold holds
    across the step.
  - With the caller holding 26 behind, both bets cost 26 at a price of 58/26, yet give Call at +0.416
    and −0.216.
- **C8. The exact call is kept apart from the bet.** (reload) C1 with 48 announced and coverage answered
  No: 20 and 24 left to call both save the 2.5 step and give Call at +0.598 and Fold at −1.113.
- **C9. The bettor's own stack.** C1 with 24 left to call and 32 announced: a bettor with 100 behind at
  the start of the river gives Call at +0.556, and one with 60 gives Fold at −1.692.
- **C10. The saved amount beats an older link.** (reload) In C1, a link saved at 24, reopened after the
  correction to 48 at the same revision, keeps 48 and Fold.
- **C11. The amount before the seat.** (reload) The 4♠3♠ river, 32 in the pot, two possible bettors
  holding 36% and 31% Q♠J♦ and otherwise K♠K♦, the bet ignored as evidence.
  - Bets of 42, 32 and 26 are prices of 1.762, 2 and 2.231, all in the 2 step: both seats fold, they
    split, and both call, with boundaries at 1.778 and 2.226. Asking the seat at the step's midpoint
    would give the wrong chip for 42 or 26. Test all three through a slider tap, and the exact price.
  - On screen: after Yes and a confirmed 2, both seats can be picked with no chip showing. The 36% seat
    then shows Call and the 31% seat Fold, and the pick changes no seat's habits.
  - Control: the 2.5 step, where both seats call throughout.
- **C12. The nearest flip where every seat agrees.** C11's seats: both fold at 1.5, only the first calls
  at 2, both call at 2.5. From 1.5 the line says "Call at 2.5 times; at 2 it depends on which seat
  bet".
- **C13. Prices in links.** (reload) The 4♠3♠ river, 12 in the pot and 100 behind, fixed at 40% Q♠J♦ and
  60% K♠K♦. `pot=1.4` folds at −1.20 and `pot=1.6` calls at +0.80 with no price question, though both
  are nearest the 1.5 step. A bare `pot=1.5` reads as the step. A confirmed 2 and a rounded 2 stay
  apart.
- **C14. Supplied facts after a correction.** (reload) 12 in a river pot, 96 behind, a check-raise, a
  fixed 37% win share. A Small bet estimated at 4 and `pot=1.8` imply a raise to 29 and Call at +0.90.
  Correcting the bet to 2: the price alone becomes a raise to 22 at 36/20, Call +0.72; a confirmed 29
  becomes 43/27, Call −1.10. Both match clean entry.
- **C15. Raises a correction makes illegal.** (reload) C14's pot, with the bet corrected from 4 to 5.
  - A confirmed raise to 9, an exact `pot=5.6` and an exact `pot=1.24` all ask again.
  - A bare 5.5 step keeps its legal 5.25 to 5.4. At a 15.5% win share it folds across them with no
    question, where its midpoint would call.
  - A bare 6 step (saved from a raise to 8) has no legal price left, since the best is 5.4. At a 20%
    win share a raise to 10 calls at +1.40 and one to 15 folds at −1.60, so the amount is asked.
- **C16. A corrected card keeps its slot.** (reload) A♣A♦ against 50.7% K♠K♦ and 49.3% 9♥8♥, a flop bet
  called on K♥7♥2♣, the turn 4♦, then 2♣ corrected to 2♥. Facing a river raise, Call is +1.22 with the
  slot kept and −1.16 with the card appended. The range and chip match clean entry. Amounts: [review](https://github.com/ntucker/poker/pull/34#issuecomment-8060741527).
- **C17. A setting for an unknown bettor.** (reload) Three seats, the player on the button facing a
  two-thirds-pot bet (`pot=2.5`), values in pots; each possible bettor holds A8's range, bluff share
  10% now and 22% at the next setting. Both seats give Fold (Call −0.433, Raise −0.144). Changing seat
  1 alone gives Raise at +0.102 for seat 1 and Fold for seat 2. In `river.test.ts`: no setting changes
  before the pick, picking seat 1 and applying the change gives Raise to 3×, and seat 2 stays
  untouched.

### Piece C: what the answer shows

- **C18. "Raise to 3 times".** Bets of 7, 8 and 9 into 12 all save the 2.5 step, and Raise wins as a
  raise to 21, 24 or 27, so the chip names no blind total until the bet is known. An all-in says its
  amount.
- **C19. Reading a draw.** K♠Q♠ on K♥7♥2♣4♦ against 75% 9♥8♥ and 25% Q♣J♦: 9♥8♥ earns +0.025 pots calling 1/3
  and −0.104 calling 1/2, so the sizes matter; without the draw, 1/3 pot is best
  (in position, 12 in the pot, 24 behind, the `raisedAndCalled` policy at depth 2). The policy's draw
  flag also marks 7♠6♠ there, which is no flush or straight draw.
- **C20. The why-line inside a step.** (reload) 9♥8♥ on K♦7♣5♠2♦ facing a heads-up all-in from K♠K♣ wins on
  the four sixes only. The model calls at 10.4 and 10.6, while the four-out rule turns from Fold to
  Call at 10.5. Both save one step, so the chip stays Call, and after refining the line claims a
  disagreement only at 10.4.
- **C21. A pre-flop setting flips the river.** (reload) Heads-up, 18 each. The button opens to 6, the
  big blind calls with 9♣8♠, both check K♥7♥2♣ and the 4♦; on the 9♠ the big blind checks and the button
  shoves 12 into 12. Full trust in the open, zero in the later actions, zero `tricky` and
  `positional`, neutral read, default order, no learning. Calling is worth 36 × share − 12: an open
  rate of 3% gives 13.07% and Fold at −7.29, and 12% gives 45.23% and Call at +4.28. Tapping the flip
  gives that chip with trust untouched. With zero trust in the open too, both give 75.45% and the
  flip goes away.
- **C22. A trust change flips it.** (reload) C25's hand and action order against 76% 9♣8♠ and 24% K♣K♦: a turn bet of 9 into 12, Big chances before risk of .06 and .40, full trust in the river check. It Checks at full trust in the turn bet (11.30 against 7.64 for betting 10) and Bets 10 all-in at half (19.85 against 19.11) or zero (29.39 against 25.22), which no `bluffsBig` setting reaches. At C25's 85/15, at zero trust the bluff
  line goes away while a trust change can still flip the chip back. The saved trust leaves the other
  actions' trust alone.
- **C23. More than one change between settings.** Fold, then Call from 28.6%, then Raise from 34.3%: the
  line names the reachable verdict and the detail shows the interval.
- **C24. An earlier bet carries the flip.** K♠Q♠ facing a turn bet and a river shove, with no
  weakest-class hands left on the river at any setting: the turn's Big bets still move the river mix,
  and Call goes from −5.15 to +2.76. The line gives the setting and no share.
- **C25. Checked to.** K♠Q♠ in position on K♥7♥2♣4♦, 19 behind at the start of the turn (10 after calling
  the turn bet), against 85% 9♣8♠ and 15% K♣K♦ that bet the turn and check the 9♠. It Checks at one
  setting and Bets 10 all-in at the next, with no river bluff share at either. The tap gives exactly
  the action and size named; at zero trust in the turn bet both settings agree and the line goes
  away.
- **C26. Acting first.** K♠Q♠ out of position against 76% 9♣8♠ and 24% K♣K♦: 12 in the pot at the start of
  the turn, check, call 9 with 19 behind each, then first on the 9♠ with 10 left. Turn Big chances
  before risk are .06 or .18 for 9♣8♠ and .40 for K♣K♦; after a river check the nines bet .35 and the
  kings .75, and they call a shove .685 and 1. It Checks at .06 (5.19 checking and folding to a shove,
  3.41 checking and calling, 2.46 betting 10) and Bets 10 at .18 (10.16, 13.86, 14.41), with no river
  bluff share. The line is offered, and goes away at zero trust in the turn bet.
- **C27. Position matters on a row street.** A♠Q♦ on K♥7♥2♣4♦ facing a 2/3-pot turn bet: Raise is worth
  +0.25 pots in position, and Fold is best out of position (range and depth: [review](https://github.com/ntucker/poker/pull/34#issuecomment-8059175124)). Also test, from the same link, Yes and No
  to "Only you two left?"; an unknown bettor with seats that agree and that differ; and a two-seat
  table with neither `twoLeft` nor `bettor` in the link, which asks neither question.

### Piece C: the outs price of a short call

- **C28. Only the chips the player can win.** 9♥8♥ on K♥7♥2♣4♦, three seats in for 4 each, the flop checked,
  the player on the button with 4 behind and the others 24; seat 1 bets 8 and seat 2 calls. Main
  prices the Big bet at 4 and says Fold, since nine outs need 37/9. The player can win only 12 + 4 +
  4, a price of 5: Call. Every Big bet here is over 6, so recorded stacks settle it with the slider
  unset. Control: D2's hand, where only a raise would split the pot, keeps main's answer.
- **C29. All-in on the flop sees two cards.** 9♥8♥ on K♥7♥2♣, 12 in the middle, 6, 24 and 24 behind; seat 1
  bets 8 and seat 2 calls. The price is 24 ÷ 6 = 4: Fold on one card, Call on both. Test with no
  slider entry, with 4 set, and with the stack unknown.
- **C30. Chips already in this street count.** Nine outs on the turn, 12 in the middle, the player 14 behind and
  the raiser and caller 24 each, so both still have chips: bet 4, a raise to 16 and a full call, amounts given, leave the last 10 able to win 12 + 4 + 14 + 14 =
  44, a price of 4.4 and Call. Leaving out the earlier 4 gives 4 and Fold.
- **C31. Two walks that save alike.** (reload) Bets of 4 and of 2 are both Small. With C30's stacks, raise and
  call they give 4.4 (Call) and 3.5 (Fold), so the amount is asked. Where every Big bet gives Call,
  nothing is asked.

### Piece D

- **D1. Ranges that share cards.** A two-opponent river where both strong holdings need K♠: B2's dealer
  gives the weak pair 20% against an exact 29%, and turns a call worth +0.16 pots into −0.19.
- **D2. A raise that would split the pot.** Three seats, everyone in for 4 before the flop, K♥7♥2♣4♦
  checked through to the turn, 24, 6 and 24 behind. Seat 2 bets 4 into 12, the player holds 9♥8♥ and
  nobody is all-in. A raise to 12 called all-in by seat 1 and by seat 2 leaves a side pot seats 0 and
  2 contest, so main's nine-outs Fold at a price of 4 stays. Also the same turn with a seat already
  all-in, and an equal-stack control.
- **D3. A bet that would split the pot.** On the river, with one opponent 2 behind and the others 12, a
  pot bet nets +8 with the side pot settled and −12 with one pot.

### Piece E

- **E1. Whether raising was open is replayed.** (reload) Three-way, button on seat 0, 12 in the flop pot
  and 24, 24, 5.5 behind. On K♥7♥2♣ seat 1 checks, seat 2 bets Small and both others call; on the 4♦
  seat 1 checks, seat 2 shoves, seat 0 calls and seat 1 calls. A flop bet of 4 leaves a shove of 1.5,
  which reopens raising for seat 1; confirmed at 5, the shove is 0.5 and seat 1 can only fold or call.
  With a 50/50 K♠K♦ and 9♥8♥ mix the call's likelihood is 98.62% at 5 with raising closed, against
  71.12% if a stale open flag were kept; full trust leaves the kings 50.70% against 35.15%. The 4-blind
  control gives 68.36%. Correcting 4 to 5 gives the same legal actions, likelihood, range and mix as
  entering 5 from the start.
- **E2. Ratios are recomputed.** (reload) A seat that folded to a bet into 12, estimated at 4 and later
  confirmed as 2, moves from a ratio of 0.70 to 0.44, and the mix matches clean entry.
- **E3. Saved cards beat an old link.** (reload) After correcting 2♣ to 2♥ on K♥7♥2♣, reopening a link at
  the same or an older revision keeps 2♥, in the live chip and in the learned mix; the old card would
  turn Call from −5 into +70. The mix after a recorded call matches entering 2♥ from the start, also
  when the turn and river were already entered.
- **E4. No false flip from a raw level.** (reload) The river with 10% Q♠J♦, 36% K♠K♦ and 54% 7♠6♠ offers
  Raise at raw `foldsALot`, while setting `foldsALot` with six folds of 20 still mixes to default and
  keeps Fold. The false flip is gone, and a real one survives a tap.
- **E5. The mix.** Raising closed, the same chances at every spot and at the reference spot: folds of 0.6,
  0.45 and 0.3 for foldsALot, default and paysOff, the player set default. Folding 6 of 20 bets gives
  t = 1.5, weights 0, 0.5 and 0.5; folding all 20 gives t = 0. The result is the same with 20 more
  calls at spots where every level folds 0% (class 0 with raising closed), and each set level comes
  back with no evidence.
- **E6. Blend, then cap.** 5♠3♠ on K♥7♥2♣4♦9♠ facing a pot bet, against 60.5% Q♠J♦ (class 3) and 39.5% K♠K♦,
  at t = 1.5 and a price ratio of 15/14. Blending first gives a fold of 1 to a raise and Raise +0.025
  pots; capping each level first gives 0.982 and Fold. Control: a case below the cap.
