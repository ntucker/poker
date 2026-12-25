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
  moving `tricky`. After-flop actions go through the same `Range.update` (`src/opponents/range.ts`);
  this plan supplies their likelihoods. It also adds one operation to `Range`: when a street's card is revealed, every holding that contains it drops to zero weight and the rest renormalize, whatever the trust, before that street's actions are applied. `Range.update` cannot do this (at zero trust it returns the range unchanged; at full trust it floors a zero likelihood). Order matters: starting the replay with the whole final board removed changes the average rates that half-trusted earlier actions mix with, and in a reviewer's river fixture (Q♠J♦ on K♥7♥2♣ 7♠ 2♥, facing 14 into 63) it turned Call (15.48% against the 15.39% needed) into Fold (15.22%). The same steps apply to presented ranges. Piece B tests that live play and a reload give the same range and that a blocked holding has zero weight at every trust.
- **Bet size is evidence.** The walk records a bet in `src/table/size.ts`'s buckets (Small: at most
  `SMALL_BET_MOST_OF_POT`, half the pot; Big; All-in), and the slider gives the price when the player sets it. A slider step stands for every price that rounds to it, half a step either side, for bets as for raises (see Depth), so the answer covers the whole step, not only its ends: piece A returns the price regions where the winning action and size stay the same, splitting at the stack limit and the fold caps and solving for where action values cross inside each piece, since a raise capped by the stack can win in the middle of a step and lose at both ends (a reviewer's river: 4♠3♠ on K♥7♥2♣4♦9♠, one known bettor, 12 in the pot and 54 behind each, the range held at 36% Q♠J♦, 32% 7♠6♠ and 32% K♠K♦ by zero trust in the bet; bets of 17, 24, 30 and 47 all save the 1.5 step, and Fold wins at 17, 24 and 47 while an all-in raise to 54 wins at 30, +0.194 blinds, Raise winning for bets from about 26.28 to 32.84; piece C tests 24, 30 and 47 through a slider tap and a reload). The range can move inside a step too, since a trusted bet's likelihood depends on its amount (the risk rule), so piece B owns the interval search: it supplies the range for each candidate amount and runs A's exact-amount values over the step, never one range frozen at the shown price; the risk rule reads the amount the bettor announced, not the chips the player can match, so a short call leaves the price, exact or a step, unable to give the bet. That must be settled while the player still acts, since the walk's Call all-in records the move and ends the advice: piece C weighs a possible short call before any move, and when coverage is unknown (stacks not yet recorded by `opponent-model.md` piece D) and the covered and short readings give different answers, it asks "Can you cover the bet?" and then the amount only if still needed (the same river with the player 24 behind: bets of 24 and 48 both cost 24 at a price of 56/24, nearest the 2.5 step, and give Call at +1.355 and −1.113 blinds, while the covered reading alone calls across the step; piece C tests both answers at the exact price and at the step, through a reload with the player still to act, and a control where the readings agree and nothing extra is asked). Two more tests in that river: with 48 announced and coverage answered No, chips left to call of 20 and 24 both save the 2.5 step and give Call at +0.598 and Fold at −1.113, so the exact call is kept apart from the announced amount through normalization and a reload until stacks are recorded; and with 24 left to call and 32 announced, a bettor with 100 behind at the start of the river gives Call at +0.556 and one with 60 gives Fold at −1.692, since the bettor's risk uses the bettor's own stack, not the game's single depth. A confirmed amount saved with the hand beats an older link at the same revision, as corrected cards do, so a link saved at 24 and reopened after the correction to 48 keeps 48 and Fold; piece C tests it and keeps it through a reload (in the fixture that follows, with the caller holding 26 behind, bets of 26 and 32 both cost 26 and leave 58/26, yet give Call at +0.416 and −0.216 blinds; piece C tests it) (a reviewer's river: 4♠3♠ on K♥7♥2♣4♦9♠, one known bettor acting first, 32 in the pot and 100 behind each, 72.5% Q♠J♦ and 27.5% K♠K♦ before the bet, illustrative Big likelihoods of 8% and 40% before risk, full trust: a bet of 26 leaves 31.447% Q♠J♦ and calls at +0.416 blinds, a bet of 32 leaves 30.696% and folds, both saving the 2 step, while weights frozen at 32 fold across the whole step; piece C tests that the 2 step asks to refine and that both answers return after confirming and a reload, with the control starting before the bet from 30.696% Q♠J♦ (the range the 32 bet leaves) and giving the bet zero trust, so the range stays fixed, where Fold holds across the step). The same regions, and the same range-per-amount search, apply to each factor's candidate setting, since the chip can hold across the step while the setting that flips it varies: with the bettor set to `paysOff` in the stack-capped river above (12 in the pot, 54 behind each, weights 36/32/32), Fold wins across the whole step, yet `foldsALot` flips it to Raise at 24, `default` at 30, and no setting at 47. So when the line would differ within the step, the chip stays and the line offers to refine the price before it names or saves a setting, and after refining it names only the change a tap actually produces; piece C extends the 24 / 30 / 47 test with that starting level, checking the setting offered, the chip after the tap, and that nothing is written at 47. When the chip differs across the step, the player refines the price within it before anything else, and the seat question of an unknown bettor is asked only where the refined price still splits the seats (a reviewer's river: 4♠3♠ on K♥7♥2♣4♦9♠, 32 in the pot before the bet, the two possible bettors holding 36% and 31% Q♠J♦ and otherwise K♠K♦, the bet ignored as evidence; bets of 42, 32 and 26 are prices of 1.762, 2 and 2.231, which all save the 2 step, and give both Fold, a split, and both Call, with the boundaries at 1.778 and 2.226; asking the seat at the step's midpoint would give the wrong chip for 42 or 26. Piece C tests the three through a slider tap and a reload, keeps the exact-price case, and uses the 2.5 step, which calls across the whole step, as the control). Part 3's policies bet one size (2/3 pot), so each opponent policy gains a split of
  its bets by size and class: strong hands and bluffs bet Big more often, medium hands and draws bet
  Small (open point 3). An All-in (the walk's `allIn` bucket) takes the Big share, with the risk
  rule applied at the whole stack, so it needs no third split. On the river, `after-flop.md`'s
  question "More than half the pot?" stays, asked only when the Small and Big shares give different actions (`GOALS.md`); a known amount settles the bucket first: a confirmed amount, or a price whose whole range (a slider step is a range) falls on one side of half the pot, and only when the player covers the all-in, since a short call's price does not show the all-in's size until stacks are recorded; facing an opening shove, though, a price range wholly below 3 proves Big even for a short call, because the call alone is then over half the pot (12 in the pot at the 2 step means a call of at least 9.6), so no question is asked (with the illustrative likelihoods below at unsure, 52% Q♠J♦ and 48% K♠K♦ folds throughout the 2 step as Big and would call as Small; piece C tests 2 with unknown coverage and no question, 3 straddling the boundary with 40% Q♠J♦, and 4 with 32% and a possible short call); and where the size is genuinely unknown each factor's change goes through the same agreement check as an unknown bettor, so a change that splits Small from Big asks the question before naming or saving it (a reviewer's river: 4♠3♠ on K♥7♥2♣4♦9♠ facing an all-in, 32% Q♠J♦ and 68% K♠K♦ before it, illustrative Small/Big chances .04/.06 and .15/.40, Call worth 20 × the Q♠J♦ weight − 4: at doubt both call at +2.40, at unsure Big folds at −0.459 while Small calls at +0.315, and at believe both fold, so from doubt the line cannot promise "Fold if unsure" without the question; piece C tests both paths through a tap and a reload, with no trust written before the answer); its No moves the All-in to the Small share for this hand's range only, and
  the risk rule still applies at the whole stack. Piece E counts only answers to bets, so the answer
  never changes what it learns. A bet on a street reached by the row, with no bucket, takes the Big
  share, and the line says so.
- **Bluffing that depends on what the bet risks.** The share of the weakest class (the bottom half,
  no draw) that bets Big falls as the bet takes more of the bettor's chips. The rule: that chance
  times (1 − r × the share of the stack the bet risks), with r = ½ by default, so an all-in bluffs
  half as often as a bet that risks little (open point 4). The chance taken off Big goes to Check, since a bluff not made is a check, not a Small bet; replaying an observed check, which has no amount, takes the risk at the Big estimate (3/4 pot, capped at the stack): with 12 in the pot and 12 behind, class 3's first-to-act row with a .06 Big split gives a check likelihood of .9225 using 9, against .90 without the transfer, and piece B pins it beside the unchanged projected row; the choice changes answers (a reviewer's river: A♣Q♦ facing 4 into 12 calls when it goes to Small and folds when it goes to Check), so piece B's calibration and replay tests pin the whole row, the All-in case included. This is Nathaniel's intent ("how likely
  they are to bluff given what they stand to lose"), and the formula is a proposal.
- **`bluffsBig` keeps its three levels and their meaning.** Piece H defined them as the share of
  bluffs in a big bettor's range: 10%, 22%, 40%. Piece B sets the weakest class's Big-bet chance at
  each level so that, averaged over reference river spots, the share of bluffs among Big river bets
  is those three numbers. The share in one spot then follows from the board and the line, rather
  than from piece H's fixed value and bluff shares (`VALUE_SHARE`, `BLUFF_POOL`), which retire. The setting moves the weakest class's Big-bet chance on every street, not only the river, so a different setting replays the whole line.

**Presented hand and consistency** (`player-model.md`, decided). The presented hand is the range a
default player would hold after the same actions; every opponent reads every other player this way
(`opponent-model.md` part 2). Consistency measures how well the line hangs together: each later
action keeps each holding's chance relative to the class most likely to take it, so a line a strong
hand takes at full rate keeps a consistency of 1. A raise before the flop, a check on a dry flop and
a big bet on a four-flush river scores low. Neither is a new input. The detail shows the presented
hand as up to three kinds of hand that make sense of the line (for example "a flush or better 25%, a set or two pair 40%, a missed draw 35%"). The kinds do not overlap: each holding counts once, in the strongest kind it fits, and whatever no named kind takes shows as "other", so the shares total 100% (piece B tests this). Each kind is shown with the player's win share against it, beside the consistency.
Win shares on the flop and turn come from the spot evaluator's runouts (every turn and river card,
scored as `src/opponents/math/deals.ts` scores a showdown); on the river the caller scores each holding with `scorer` (`src/postflop/range.ts`) and weights it by the range (not `holdingScores`, which sorts the scores and drops which holding each belongs to). Not `showdownAgainst`, which splits
holdings by piece H's retiring `VALUE_SHARE` and `BLUFF_POOL`. The answer asks for the current read
only when a low consistency and a read would flip it.

### Valuing each action

For each legal action, the value is what the player collects minus what the player puts in from now
on, played to the end of the hand:

- The opponent acts by its policy, priced as part 3 prices it (fold chances scale with the price of
  a capped bet). Its projected play keeps the trained Check/Bet row at 2/3 pot; the split of bets by size and the risk rule's move from Big to Check apply only to actions the walk observed, when they narrow the range. They change the first action otherwise (a reviewer's river: Q♣J♦ first against 52.2% 8♣6♠ and 47.8% K♠K♦ bets 4 for 5.125 blinds over Check's 5.011 with the trained row, and checks with the risk-adjusted one). Piece B tests that distinction beside piece A's frozen-policy comparison.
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

**Bet sizes for the player.** A bet is tried at 1/3, 1/2, 2/3 and 1 pot; a raise at 3 times the bet. Piece A gets the pot in blinds, and first drops every size the betting rules forbid (`src/table/betting.ts`: at least the big blind, a raise at least the last raise, except a short all-in), then ranks the rest; otherwise a limped two-blind river pot would name a bet of 2/3 of a blind (a reviewer's fixture: K♠K♦ on K♥7♥2♣4♦9♠, checked to the player, against a range of only Q♠J♦ in the default policy's class 3, ranks 1/3 pot first), where the test expects 1/2 pot (worth 2.213 blinds against 2 for a pot-sized bet). These limits are on what the answer recommends; an opponent's overbet is still answered, as main answers it today (`src/postflop/decide.test.ts`). All-in is tried only where it is no bigger than those: a bet when the stack behind is at most
the pot, a raise when it is at most 3 times the bet. Only the decision in front of the player uses
these sizes; every later bet keeps `BET_SIZES` (2/3 pot, raises to 3 times), the size the policies
were trained at. An opponent's fold chance in its policy is for the 2/3-pot size; at another size it
scales with the price (`actionChance` in `src/opponents/math/policy.ts` already does this below full
size), now up to a pot as well. Above full size the raise chance is kept first, the scaled fold chance is capped at 1 less the raise chance, and the call takes what is left, so no chance goes below 0. The same rule prices an opponent's observed bet beyond these sizes when pieces B and E replay it (a reviewer's fixture: a bet of 30 into a three-way pot of 3, a price ratio of 5/3, against `foldsALot`'s `c3draw` row of 0.60, 0.37 and 0.03 gives a fold of 0.97, a call of 0 and a raise of 0.03, where capping the fold at 1 alone left the call at −0.03 and `Range.update` refused it); with raising closed the fold is still capped at 1 less the raise chance, and that chance stays with the call it is credited to, so a closed call there has a likelihood of 0.03, not 0; tests run that row with raising open and closed through replay and learning (fed the pot bet's price ratio of 7/6 unchanged, `actionChance` would give the default class 3 a fold of 1.05 and a call of −0.05). The ratio is taken against the trained 2/3-pot size, not through `streetPaths` (which uses the size it is given as its own reference) or `priceShare` (which caps the ratio at 1), and the trained game is unchanged. Piece A tests that every row is non-negative and sums to 1, a closed raise included, and that a pot bet gives a ratio of 7/6 and folds from all of the default class 3, since a row can sum to 1 and still be wrong.

Bigger bets are not tried because the model has no basis for how strong hands answer them, and that
guess alone would pick the answer. Example, on the river with the best possible hand, 10 pots
behind, against the default opponent's unnarrowed river range (classes 5%, 15%, 30%, 50%): a 2/3-pot
bet gets folds from 59% and is worth about 1.3 pots. Scaling folds by price to an all-in of 10 pots
(price 10/21 against 2/7, so folds times 1.67) leaves the top 20% of hands calling 94% of the time
and the next 30% calling 25%, so all-in is worth 3.6 pots and the model would shove every strong
hand. Whether players call a 10-pot shove with the top 20% of hands is exactly what no source
measures (`opponent-model.md` found no data on folds by bet size). Open point 5.

The chip names the size in blinds, as `ux-principle.md` keeps pot fractions out of headlines: "Bet 12". Where the blind total varies across a price step while the verdict holds (bets of 7, 8 and 9 into 12 all save the 2.5 step, and Raise wins as a raise to 21, 24 or 27), the chip says "Raise to 3 times" until the bet is known, the verdict comparing the 3-times size rather than a blind total, and an all-in, fixed in blinds, says its amount; piece C tests both; the detail adds the bucket and the fraction ("Big, about the pot"), so 1/3 and 1/2 pot stay apart on the chip by their amounts. As before
the flop, it names the smallest size worth within 0.1 blinds of the best, and never crosses the
action boundary to do so. Piece H's cap stays as a stated exception: when calling needs more than 20 times the call to break even, Call is ruled out whatever the price, and the flip search keeps that; the cap only ever chose between calling and folding, so Raise is still compared with Fold and can win (`advisor-and-outs.md` made the cap policy; `src/postflop/decide.test.ts` tests it). At exactly 20 the cap does not apply. Whether to retire it is open point 14.

**Depth.** Values need the chips behind in pots. Once `opponent-model.md` piece D records pre-flop
amounts and stacks, the depth at the flop is exact. Later bets are buckets, so a Small bet counts as 1/3 of the pot and a Big one as 3/4 unless the slider says otherwise (open point 10). A raise that is not all-in is saved without a size (`src/table/hand.ts`), and the slider clears on a new revision, so a raise counts as 3 times the bet it raised (the game's raise size) on every street: on later streets and on reload, and on its own street when the player faces it, unless the pot slider is set. Then the raise R follows from the price m (the pot already in the middle over the call, `src/price/price.ts`) and every contribution the walk records this street, including those of seats that folded since. With M the middle just before the raiser adds chips, a the raiser's earlier contribution this street and h the player's, a fully covered raise with nothing added after it is priced m = (M + R − a) ÷ (R − h), so R = (m·h + M − a) ÷ (m − 1), with no finite raise at a price of 1; a slider step stands for every price that rounds to it, half a step either side, so the first step covers prices from 1 up to 1.25 and every raise from there up to the stack, and the raise is a range, not a point. What the player supplied is kept as supplied: a price stays a price and the raise is recomputed from it after an earlier bet is corrected, while a confirmed raise amount stays an amount and the price is recomputed; a kept amount, or a raise recomputed from a kept price, that the betting rules no longer allow after the correction (below the new minimum raise, or more than the raiser has) is dropped and the amount question asks again, while a rounded step is first cut to its legal prices and asks only if those still split the answer (with the opening bet corrected from 4 to 5, a confirmed raise to 9, an exact `pot=5.6` and an exact `pot=1.24` all ask again, but a bare 5.5 step keeps its legal 5.25 to 5.4 and, at a 15.5% win share, folds across it with no question, where its midpoint would call; and a step with no legal price left is dropped and the whole legal range is weighed as for an unset price, never read as agreement: a bet of 4 and a raise to 8 save the 6 step, and after correcting the bet to 5 the best legal price is 5.4, so at a 20% win share a raise to 10 calls at +1.40 and one to 15 folds at −1.60, and the amount is asked; piece C tests these after a cold reload) (12 in a river pot, 96 behind each, the range held fixed at a 37% win share against a check-raise: a Small bet estimated at 4 and `pot=1.8` imply a raise to 29 and Call at +0.90; correcting the bet to 2 makes the price-only path a raise to 22 at 36/20, Call +0.72, and the confirmed-29 path 43/27, Call −1.10; piece C tests both against clean entry through normalization and a cold reload). When the chip differs across that range, the answer asks for the amount before naming one (with 12 in a river pot and 96 behind each, check, bet 4, raise to 88 is a price of 1.238, nearest the 1 step; read as the 1.5 step it would be a raise to 44, and at a 42% win share Call goes from −5.04 blinds to +2). Piece A tests the price interval and the amount question, and piece C tests them from a tap and from a saved link, with the corrected amount surviving a reload, on a reviewer's pair inside one step: at a 44.8% win share, raises to 88 and 92 both round to 1 and give Call +0.224 and −0.192 blinds, so the amount is asked; 42%, where every raise in the step folds, is the control with no question. Later contributions add to M, and chips a short call cannot match come back before pricing. Heads-up from the start of the street (M = P + b, a = 0, h = b): with P = 12 and b = 4, a raise to 8 is a price of 6 and a raise to 24 a price of 2, and both come back. A street that became heads-up is the case two-seat arithmetic gets wrong: three seats, 12 in the middle, seat 2 bets 4, seat 0 calls, seat 1 raises to 10 and seat 2 folds; seat 0 faces 6 into 30, a price of 5, and M = 20, a = 0, h = 4 give back 10, where the two-seat formula gives 9. Piece A tests all three, and piece C through the walk and a reload. The walk saves only Small or Big for a bet that is not all-in, so b is a confirmed amount where the walk has one, and otherwise the bucket's size above. Every estimate is kept to the sizes the walk allows: within the stack, consistent with the all-in flags, and leaving chips behind when the walk shows betting on a later street (with 10 behind, "bet 4, raise to 8, call" followed by turn betting cannot be a raise to 12). When the estimate flips the answer, the answer asks for the amount, and piece C's test runs through a reload; piece C also keeps confirmed amounts with the hand when the turn's page params clear, so the next street reuses them; this matters, since with 12 blinds in the pot and 96 behind, "bet 4, raise to 8, call" leaves 3.1 pots for the turn and "raise to 24" leaves 1.2. When depth flips the answer, the line names the assumption and the depth question lets the player correct it. Until piece D,
depth is a factor whose default is 100 blinds behind (the reference stack of `opponent-model.md`)
over the flop pot the walk's pre-flop line implies: 30 to 40 pots in an unraised pot, about 7 after
a raise to 6 blinds that one seat calls and the blinds fold (open point 10). It is asked only when it flips the
answer ("Call if stacks are under 4 pots").

**Time.** Measured on a 2026-12-18 container with the repo's `FlopStrengths`: building every
holding's class for one flop and all its turns and rivers takes 0.2 s with a JIT and 1.55 s without
one (`node --jitless`, the nearest stand-in for Hermes on Android). Scoring a turn spot's 46 river
boards takes 35 ms without a JIT. So the turn and river are cheap; the flop is over a phone's budget
if done exactly. The target is 300 ms per answer on Android, off the render path (open point 12). On the flop, if
the exact build is over the budget on a device, piece A deals a seeded sample of turn cards, each
with all its rivers, and measures how often the action or size changes
against the exact answer on reference spots; more than 1 in 20 adds "Rough: runouts sampled" to the
line. Draw flags are not sampled: a flop draw flag counts the turn cards that lift a holding into the
draw class, so piece A classes every holding on every turn before sampling (cheap next to the rivers). Each holding's flag counts the 47 turns its own two cards leave of the 49 off the board, as `FlopStrengths` counts them, never removing the player's cards: removing them would leak the player's hand into the opponent's play (with A♥Q♥ on K♥7♥2♣, 9♥8♥ would fall from 9 qualifying turns to 7, under the cutoff of 8). Both hands' cards are removed only from the runouts actually dealt. The board is known before the player's turn, so the build can start when the flop is entered. Evaluations run off the render path and can finish out of order, so the screen shows a result only for the current complete input (cards, board, betting, price, seat settings, and the answers to its questions: who is left, which seat bet, more than half the pot); the slider and those answers can change without a new hand revision (`src/table/ui/tableParams.ts`), so piece C tests an earlier evaluation that finishes after the slider moves, a question is answered or the board changes.

### What the answer shows

Every spot `after-flop.md` leaves with "no chip, one line" gets an answer when only two players are
in, except a raise over a raise (below, open point 9): betting first (Check or Bet, and how much), a
made hand facing a bet, a raise faced on any street (a raise over a bet), and a small bet on the
river. This replaces `after-flop.md`'s no-chip rule for those spots, as its open point 4 expected.
Part 3's game allows one raise a street (`src/opponents/math/policy.ts`), so a raise over a raise
keeps what main shows today until a later piece extends the game (open point 9): on the flop and
turn a draw keeps `after-flop.md` piece C's outs answer (`spotOf` sends every owed flop or turn
spot there), and other spots keep no chip and one line. For later streets, a seat that re-raised is
weighted by its policy's chance of raising a bet (`facingBet`'s raise), the strongest action the
policy has, not by the bet it made first. That is for narrowing only: piece E does not learn from a re-raise, since the trained row facing a raise has no raise to credit it to, and tests the skip. The river
answer for a big bet moves to the model.

- **Chip**: the action worth most (Check, Bet, Fold, Call, Raise), and the size for Bet and Raise.
- **One line**: the first factor that flips the action or size. Every input that built the range or the projected play is tried, whenever the player acts, since `decisionOf` tries only the factors it is given; the order below only picks which flip leads. In this order: the bettor's
  `bluffsBig` of each seat whose setting can change the replay, facing a bet, checked to or acting first (said as the bluff share where the chip would change, found only where another of the three `bluffsBig` settings, run through the trusted range updates, gives a different chip from the seat's current setting, since a share no setting reaches is no flip; the search runs from the current setting toward the nearest setting with a different chip, and the line names the chip at that nearest setting, which is what tapping the line applies (`decisionOf` saves the verdict and input at the next setting): "Raise if seat 3 bluffs often". Between two settings the winner can change more than once (a reviewer's fixture goes Fold, then Call from 28.6%, then Raise from 34.3%); the line still names the reachable verdict, and the detail shows the in-between interval. Each setting is tried by replaying the whole line, earlier Big bets included, since they change who is left by the river. The whole-line replay decides: a share is quoted only when moving the bluff share of the bet being faced, on whatever street, reaches the same chip as the nearest setting's replay, and otherwise the line names the setting and its chip with no share ("Call if seat 3 bluffs often"; a reviewer's line, K♠Q♠ facing a turn bet and a river shove, has no weakest-class hands left on the river at any setting, yet the turn's Big bets move the river mix and Call goes from −5.15 to +2.76 blinds). Checked to, the setting can still decide whether to bet: K♠Q♠ in position on K♥7♥2♣4♦ with 19 behind at the start of the turn (10 after calling the turn bet), against 85% 9♣8♠ and 15% K♣K♦ that bet the turn and check the 9♠, Checks at one setting and Bets 10 all-in at the next, with no river bluff share at either. Piece C tests that tapping the line gives exactly the action and size it names, with no invented share, and that with zero trust in the turn bet both settings agree and the line goes away. Acting first counts too: the 76% 9♣8♠ and 24% K♣K♦ turn with K♠Q♠ out of position (pot 12 at the start of the turn, check, call 9 with 19 behind each, then act first on the 9♠ with 10 left), with illustrative turn Big chances before risk of .06 or .18 for 9♣8♠ and .40 for K♣K♦, the nines betting .35 and the kings .75 after a river check and calling a shove .685 and 1, Checks at .06 (5.19 checking and folding to a shove, 3.41 checking and calling, 2.46 betting 10) and Bets 10 at .18 (10.16, 13.86, 14.41), with no river bluff share; piece C tests that the line is offered there and goes away at zero trust in the turn bet. That share is found by moving the bluff share of the range and comparing every action and size again at each share,
  exactly as the chip is chosen, not by the bluff-catcher formula: "Call if seat 3 bluffs more than
  1 in 4 of these bets"; where Raise can beat both Fold and Call, the line names the share where
  the chip turns to Raise, which can sit below where a call breaks even), the opponent's `afterFlop` level (the factor is the level the player sets; once piece E learns, each other setting is tried by recomputing the learned mix with that setting as the prior, never by trying a raw level, so the line names only a chip that tapping the setting gives; a reviewer's river fixture with 10% Q♠J♦, 36% K♠K♦ and 54% 7♠6♠ offered Raise at raw `foldsALot` while the setting `foldsALot` with six folds of 20 still mixes to default and keeps Fold; piece E tests that this false flip is gone and a real one survives a tap and a reload), the price, the depth, the seat's pre-flop settings that built its starting range (`raises` today, the opponent-model settings once they land: heads-up with 18 each, the button opens to 6, the big blind calls with 9♣8♠, both check K♥7♥2♣ and the 4♦, and on the 9♠ the big blind checks and the button shoves 12 into 12; with full trust in the open, zero trust in the later actions, zero `tricky` and `positional`, neutral read, default order and no learning, an open rate of 3% gives 13.07% win share and Fold at −7.29 blinds, and 12% gives 45.23% and Call at +4.28, calling being worth 36 × share − 12; piece C tests that tapping the raise-level flip gives that chip after a reload with trust untouched, and that with zero trust in the open too both give 75.45% and the flip goes away),
  the trust in each action observed this hand (believe it, unsure, doubt it, as before the flop), each tried alone with every other action's trust held, so the line can say "Bet 10 if unsure about the turn bet"; tapping saves that trust on that action in the hand, which the walk does not store today, so it survives a reload, leaves the other actions' trust alone and goes away when that action is undone (a reviewer's checked river: K♠Q♠ against 76% 9♣8♠ and 24% K♣K♦ Checks at full trust in the turn bet and Bets 10 all-in at half or zero, which no `bluffsBig` setting reaches; in the 85/15 version above, at zero trust in the turn bet the bluff line goes away while a trust change can still flip the chip back. Piece C tests both),
  the current read. A factor that flips nothing is dimmed, as `decisionOf` does today.
- **Reading a draw** (`GOALS.md`, goal 2, defense): when the opponent's range holds draws and the
  bet size flips on them, the line says so, naming the actual sizes, since 1/3 and 1/2 pot are both Small: "Bet 12: a flush draw calls 4 profitably" (amounts in blinds, fractions in the detail) (a reviewer's turn, K♠Q♠ on K♥7♥2♣4♦ against 75% 9♥8♥ and 25% Q♣J♦: 9♥8♥ earns +0.025 pots calling 1/3 and −0.104 calling 1/2; without the draw, 1/3 pot is best). The kind of draw comes from the cards (straight or flush outs), not the policy's draw flag, which also marks 7♠6♠ there.
- **Numbers, one tap away**: each action's value in blinds, the presented hand with its kinds and
  consistency, the outs count and its price when the player has a draw.
- **Draws facing a bet.** `after-flop.md` piece C answers these from the outs price alone. The model
  also counts what happens later (a raise behind, being paid when the draw hits, folding out the
  bettor with a raise). The model's chip leads, and the line keeps the outs price, so the ballpark
  of goal 2 stays on screen: "9 outs: call at a pot of about 4 times your call" (the rounded rule of `ux-principle.md`, 38 ÷ 9); an instruction to act names the first payable slider step, as `DrawPrice` does (`decideDraw` folds at exactly 4 times and calls at 4.5). When the model's action
  differs from that price, the line says why instead: "Call: 9 outs need about 4 times, but seat 3 pays
  off when the flush comes" (open point 6). The why-line appears only on the side of a price step where the outs price and the model disagree: 9♥8♥ on K♦7♣5♠2♦ facing a heads-up all-in from K♠K♣ wins on the four sixes only, so the model calls at both 10.4 and 10.6 times while the four-out rule switches from Fold to Call at 10.5; both save one step, so the chip stays Call, and after refining the line claims a disagreement only at 10.4. Piece C tests this, including after a reload. The outs price and its words come from the helpers main's draw answer already uses (`DrawPrice` in `src/outs/ui/DrawPrice.tsx`, the words in `src/outs/ui/handWording.ts`, `multipleNeeded` in `src/price/price.ts`).
- **A street reached by the row** (no walk): neither the pre-flop line nor who is still in is
  known; the row gives only the street (`rowDrawBet` in `src/postflop/spot.ts`). The model answers
  only heads-up, so it asks the river's question "Only you two left?" (`RiverBet.tsx`), and only
  when the model's answer differs from what main shows there today. Yes gets the model's answer
  against one opponent whose range is the pre-flop range of a raise and one call (part 3's
  `raisedAndCalled`, the most common heads-up line), narrowed only by the bet faced; the line says "Assumes a raise and a call before the flop, and no earlier bets" (open point 7). The answer also needs position, which the policies tell apart (`POSITIONS` in `src/opponents/math/afterFlop.ts`): with A♠Q♦ on K♥7♥2♣4♦ facing a 2/3-pot turn bet, a reviewer's fixture made Raise worth +0.25 pots in position and Fold best out of position. Position comes from the bettor's seat and the button (`postflopOrder` in `src/table/order.ts`; the helpers in `position.ts` use the pre-flop order, which reverses the two seats heads-up) when the bettor is known, as on the river when the player names the seat (`river.ts`). Otherwise the answer values every seat that could have bet. If they all give the same chip, it shows that chip. If they differ, it asks "Which seat bet?" and shows no model chip until the player picks one: on the flop and turn a draw keeps the outs answer meanwhile, and on the river nothing (piece H's range, which main uses for an unknown bettor today, retires with piece C). Piece C tests both cases with the price set, on screen as well as in state: today `RiverBet` renders the panel that holds "Which seat bet?" only when there is an answer, so hiding the chip must not hide the seat picker. After Yes and a confirmed 2 price in the 36% / 31% river below, both seats can be picked with no chip showing, picking the 36% seat shows Call and the 31% seat Fold, and the pick changes no seat's habits; the 2.5 step, where both seats call, is the control. A shared chip does not mean a shared flip: each factor is run through the same agreement check before it is offered. A change that applies to every seat (price, depth) names its chip when all seats still agree after it, and when they split it is still offered, as "At a pot of 6 the answer depends on which seat bet", whose tap first refines the price within the step where the step spans more than one verdict (above) and opens "Which seat bet?" only where the price is confirmed exactly (a confirmed price is the amount question's answer, which piece C keeps with the hand and writes to the link as its own param beside `pot`; `pot` alone reads as a rounded step only when its value is on the slider grid; a valid value between steps, which today's river flow and `potOf` accept and keep exactly, reads as an exact price with no question (4♠3♠ on K♥7♥2♣4♦9♠, 12 in the pot, 100 behind each, the range fixed at 40% Q♠J♦ and 60% K♠K♦: `pot=1.4` folds at −1.20 and `pot=1.6` calls at +0.80, both nearest the 1.5 step). Moving the slider clears the confirmed amount and returns any of these to the rounded behavior. Piece C tests a confirmed and a rounded 2 side by side after a reload, and `pot=1.4`, `pot=1.6` and a bare `pot=1.5` through normalization and reload, the first two with no price question) or the refined price still splits the seats, and then gives that bettor's chip, so a flip on one possible bettor is never hidden; the search checks agreement at each step and does not stop at a split, so the line names the nearest change where every seat agrees and adds the split before it (a reviewer's river: 4♠3♠ as in piece A, the two possible bettors holding 36% and 31% Q♠J♦ and otherwise K♠K♦, the bet ignored as evidence: both fold at 1.5 times, only the first calls at 2, both call at 2.5, so the line from 1.5 says "Call at 2.5 times; at 2 it depends on which seat bet", and piece C tests it); a change to one seat's setting is offered as "Set which seat bet", which opens "Which seat bet?", saves nothing before the pick, and then offers that bettor's flip (a reviewer's three-seat fixture: the player on the button, facing a two-thirds-pot bet (`pot=2.5`, the price in calls), values in pots, each possible bettor holding piece A's 4♠3♠ spot, bluff share 10% now and 22% at the next setting: both seats give Fold at −0.433 Call and −0.144 Raise, while changing seat 1 alone gives Raise at +0.102 for seat 1 and Fold for seat 2). Piece C extends the unknown-bettor test in `river.test.ts`: no seat's setting changes before the pick, picking seat 1 and applying the change gives Raise to 3× after a reload, and seat 2 stays untouched; the guard in `river.ts` that refuses to save a habit with no named bettor stays. No or no answer keeps what main shows: on the flop and turn the outs answer for a draw, otherwise no chip; on the river, where main already asks this question, No keeps the more-players line and no answer keeps no call or fold. Piece C tests both paths from the same link. On a two-seat table the opponent is already known, as `river.ts` treats it today, so a row link with neither `twoLeft` nor `bettor` gets the model's answer with neither question; piece C tests it beside the three-seat case.
- **Three or more players in**: until piece D, every spot keeps what main shows today. A draw on the
  flop or turn keeps `after-flop.md` piece C's outs answer (main answers it with any number of
  players, `src/postflop/spot.ts`); the other spots keep no chip and one line.

### Learning how a seat plays after the flop

`after-flop.md` leaves this to the model plan. From the session's walked hands, each seat's answers
to bets after the flop (fold, call, raise) are counted, recomputed from the hands every time as
`opponent-model.md` piece E counts pre-flop actions. Each `afterFlop` level gives a chance of each
answer for a seat holding its usual range; the counts weight the three levels, with the level the
player set counting as 20 answers (open point 11). The mix is a point t on the line from foldsALot (0) through default (1) to paysOff (2), each point blending its two neighbouring levels. Each observed answer counts by its own chance at its own spot (class, street, bet or raise, price) under the blend at t, so a spot where every level answers alike leaves t where it was, and tied levels need no special case. The starting density is flat on 0 to 2, and the prior adds 20 answers at a fixed reference spot that does not depend on what was observed (facing a 2/3-pot flop bet, holding the seat's usual range, averaged over all flops; three constants per level, computed once with the tables), spread over the actions by the set level's chances there. The mix is the posterior's highest point, so with no evidence it is exactly the set level, as today. An observed answer that every level gives no chance (which the model rules out) is skipped rather than zeroing the posterior, and the PR logs how often that happens. A call where raising was closed counts with the call and the raise chance together, the same likelihood the policy uses (`creditedActions` in `src/opponents/math/policy.ts`). Example with illustrative chances, raising closed so every answer is a fold or not, and the same chances at every spot: folds of 0.6, 0.45 and 0.3 for foldsALot, default and paysOff, the reference spot too, the player set default, and the seat folds 6 of 20 bets: t = 1.5, weights 0, 0.5 and 0.5; had it folded all 20, t = 0, all foldsALot. Piece E's tests pin those weights, give the same result with and without 20 more calls at spots where every level folds 0% (class 0 with raising closed), and give each set level back with no evidence. The answer uses that mix of the three policies, blending their base rows first; price scaling and the fold cap then apply once to the blended row, the same rule in evaluation, replay, likelihoods and the flip search. The order matters at the cap: 5♠3♠ on K♥7♥2♣4♦9♠ facing a pot bet, against 60.5% Q♠J♦ (class 3) and 39.5% K♠K♦, at t = 1.5 and a price ratio of 15/14, blending first gives a fold of 1 to a raise and Raise +0.025 pots, where capping each level first gives 0.982 and Fold. Piece E tests that case and a control below the cap. `bluffsBig` is
not learned, since the walk does not record shown cards.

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
Tests use seeded randomness and cases with exact answers.

### Piece A: the spot evaluator

Needs `opponent-model.md` piece B (PR 27) and the binary table files (PR 35), both merged.
`src/opponents/math/spot.ts`: the value of each legal action at a heads-up spot, given the cards,
the board, the betting on the street, the line, position, depth and the opponent's range weights. It
reuses `game.ts` (started mid-street rather than at the flop) and `FlopStrengths`. No screen change.
Tests: chips collected equal chips put in; the three-action flip-line fixture from the review (4♠3♠ on K♥7♥2♣4♦9♠ facing 2/3 pot, bluffs Q♠J♦, value 40% K♠K♦ and 60% 7♠6♠: at 22% bluffs Raise +0.102 pots, Call −0.153), so the chip and the line agree; on the river with the opponent checking, the value of a
bet equals exact arithmetic over the range; the nuts never folds on the river (not earlier: on 5♣6♣7♦, 8♥9♥ facing a shove of 30 into 12 from 8♣9♣ ties 630 runouts of 990 and loses 360, so it folds, a flop control); averaged over flops with part 3's
reference ranges, with the first decision also taken from the frozen policy (as the tables were
made), the value matches the hand's table in `flop/<hand>.bin` (read through `getAfterFlopTable`)
within the dealing noise piece B reported; with the first decision chosen from the real cards, the
value is never lower than that. These comparisons use the raw best value, before the 0.1-blind preference for a smaller size, since the size shown can rightly earn a little less than the frozen choice; the preference has its own test. Spikes, in the PR description: time per answer on Android for flop,
turn and river (Remote Control device check); the flop sample if needed, with its flip rate; and on
turn spots, where it is cheap, how often the frozen-policy answer differs from choosing every later
decision exactly.

### Piece B: ranges through the hand

Needs A and `opponent-model.md` piece C (each seat's pre-flop range from its settings).
`src/opponents/afterFlopRange.ts`: narrowing by after-flop actions with trust and the floor, the
Small and Big split, the risk rule, `bluffsBig` calibrated to piece H's shares, presented hand and
consistency. **This PR waits for the owner**: its description prints the split tables, the
calibrated `bluffsBig` chances, and five worked lines (including the two examples above) with the
range's kinds after each action.

### Piece C: answers on the Table tab, heads-up

Needs B; `after-flop.md` pieces B and C (PRs 31 and 44) have merged. The answers above in every heads-up
spot; piece H's range constants retire, and its tests move to the model with the expected changes
listed. Board cards keep their streets from piece C on, since ranges are weighed street by street and a live answer is wrong otherwise: today a board tap drops the card and the next pick is appended (`src/table/ui/TableScreen.tsx`), so correcting the flop after the turn moves the turn onto the flop. Piece C makes a board tap empty that slot in place; only a pick made from that slot (its picker names it, such as "flop card 3") fills it, and a card picked for a new street goes to that street's own slot, never an earlier empty one, and while a slot is empty, answers on its street and later ones are left out. (A reviewer's hand: A♣A♦ against 50.7% K♠K♦ and 49.3% 9♥8♥, a flop bet called on K♥7♥2♣, the turn 4♦, then 2♣ corrected to 2♥; facing a river raise, Call is +1.22 blinds with the slot kept and −1.16 with the card appended.) Piece C tests that a corrected flop gives the same range and chip as clean entry, through page-param normalization (`src/table/ui/tableParams.ts`) and a reload, and piece E stores that same history. Once piece E saves it, the saved cards own a walked hand: a link for the same hand whose cards differ, at the same or an older revision, shows the saved cards, and only an explicit card edit replaces them (a reviewer's river: after correcting 2♣ to 2♥, reopening the old link would turn Call from −5 blinds into +70). Links to hands that were never walked work as today. Piece E tests the same and an older revision through a cold reload, with the live chip and the learned mix both on the corrected cards. Once `opponent-model.md` piece D records stacks (the walk cannot know the player's own stack until then, `after-flop.md`), it also fixes main's outs price where the player's own call would be all-in for less than the bet and two or more other seats contest the rest: the price counts only the chips the player can win, the middle before the bet plus a matching share of each bet. A reviewer's turn: 9♥8♥ on K♥7♥2♣4♦, three seats in for 4 each and the flop checked, the player on the button with 4 behind and the others 24; seat 1 bets 8 and seat 2 calls. Main prices the Big bet at 4 and says Fold, since nine outs need 37/9; the player can win only 12 + 4 + 4, a price of 5, which is Call. Every Big bet here is over 6, so with the stacks recorded the bucket settles it. A call known to be all-in also sees every card to come, so the price is for both cards on the flop, and that number of cards carries through piece D's fallback too (9♥8♥ on K♥7♥2♣ with 12 in the middle, 6, 24 and 24 behind, seat 1 bets 8 and seat 2 calls: the eligible price is 24 ÷ 6 = 4, Fold on one card and Call on both; tests with no slider entry, with 4 set, and with the stack unknown). Until then main's answer stands, and the slider lets the player set the price. Tests: that turn with the slider unset, beside the case where only a raise would split the pot (24, 6 and 24 behind), which keeps main's answer, and one, with the bet and raise amounts given (the walk saves only Small and an unsized raise, so the answer asks for the amounts when they flip it, as under Depth), where the player already put chips in this street, which count among what the player can win (nine outs on the turn, 12 in the middle and 14 behind: bet 4, a raise to 16 and a full call leave the last 10 able to win 12 + 4 + 14 + 14 = 44, a price of 4.4 and Call, where leaving out the earlier 4 gives 4 and Fold). The amount question itself is tested from two walks that save identically: bets of 4 and of 2 are both Small, and with the same raise to 16 and call they give 4.4 (Call) and 3.5 (Fold), so the answer asks, through a reload, while the case where every Big bet gives Call asks nothing.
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
action over seeded sampled deals. The deals must follow the ranges jointly: B2's dealer redraws only the seat whose cards collide, which biases the deal when ranges share cards (a reviewer's two-opponent river fixture, where both strong holdings need K♠, gave the weak pair 20% in sampling against an exact 29%, and turned a call worth +0.16 pots into −0.19). Piece D keeps the sequential draw but weights each deal so that each legal combination counts by the product of its range weights: a seat drawn from the holdings the earlier seats leave free carries a factor of the weight those free holdings total, which corrects the bias without rejecting deals (`player-model.md` rules out rejection sampling). Narrow ranges are enumerated instead. Each opponent count has a policy: `multiway-policy.json` holds 2, 3, 4, 6 and 8 opponents and none for 5 or 7, and policies cannot be read between counts as values can (at `raisedAndCalled`, first to act, depth 8, the turn's `c3draw` facing a bet calls at 4 opponents and folds at 6), so piece D trains the 5 and 7 policies with B2's script (raising `AFTER_FLOP_VERSION`) and keeps every real opponent in the deal. The seed check uses two distinct named streams of `seededRandom` (two bare seeds gave identical draws in a reviewer's run), with a bounded number of deals and the fallback below when they run out of time. Side pots stay out of scope (see "Not in this plan"), including ones a candidate action would create: before comparing actions, piece D checks each seat's chips behind, and if any reachable answer leaves a side pot that two or more seats contest, piece D names no model chip, rather than dropping that bet and naming another action. The spot keeps exactly what main shows for it today: the side-pot line on a flop or turn call when a seat is already all-in, the outs answer for a draw on a flop or turn call when none is (that answer is about calling now, and calling now keeps one pot; where the player's own short call splits it, piece C's price counts only the chips the player can win), and the betting-first or more-players line when betting first or on the river, all-in seat or not. (A reviewer's turn: three seats, everyone in for 4 before the flop, flop K♥7♥2♣4♦ checked through to the turn, seat 2 bets 4 into 12, the player holds 9♥8♥ and nobody is all-in; with 24, 6 and 24 behind, a raise to 12 called all-in by seat 1 and by seat 2 leaves a side pot seats 0 and 2 contest, yet main's nine-outs Fold at a price of 4 stays.) (A reviewer's river fixture, with one opponent 2 behind and the others 12: a pot bet nets +8 with the side pot settled and −12 with one pot.) This needs each seat's stack, which `opponent-model.md` piece D records; until then a seat the walk marks all-in is taken to have nothing behind (main's guard already gives such a spot the side-pot line, `src/postflop/spot.ts`), every other seat is taken to cover the depth, and the PR lists the full check as waiting on recorded stacks. Tests: that hand, that turn, the same turn with a seat already all-in, and an equal-stack control. It adds an exact two-opponent reference test by enumeration beside the seed check, and measures on a device, at 2 to 8 opponents, the time per answer
and how often the action changes between two seeds. Where an answer cannot be both within the 300
ms budget and stable between seeds, the spot keeps what main shows today (the outs answer for a
draw, otherwise no chip and one line) and the PR lists those spot kinds.

### Piece E: learning after-flop play from the walk

Needs C and `opponent-model.md` piece E (its recompute-from-the-session counting). The counts and
the mix of policies above. The likelihood needs each answer's spot, which the walk's saved actions alone do not hold: the board and the player's cards live in page params, and an Android restart drops them. So piece E saves, with the hand in local storage, one confirmed card history (the player's two cards and the board), replaced whenever the player corrects a card, and a record per answer to a bet after the flop: the street and the situation (bet or raise faced). Whether raising was open is not stored either: it comes from the same replay of the betting rules (`src/table/betting.ts`) that prices each answer, since a short all-in reopens raising or not depending on the amounts (a reviewer's three-way hand, button on seat 0, 12 in the flop pot and 24, 24, 5.5 behind: on K♥7♥2♣ seat 1 checks, seat 2 bets Small and both others call; on the 4♦ seat 1 checks, seat 2 shoves, seat 0 calls and seat 1 calls. A flop bet estimated at 4 leaves a shove of 1.5, which reopens raising for seat 1 after its check; confirmed at 5 the shove is 0.5 and seat 1 can only fold or call. With a 50/50 K♠K♦ and 9♥8♥ mix, the call's likelihood at the corrected price is 98.62% with raising closed, against 71.12% if the stale open flag were kept, and full trust leaves the kings 50.70% against 35.15%; the legal 4-blind control, at its own price, gives 68.36%). Piece E tests that correcting 4 to 5 and reloading cold gives the same legal actions, call likelihood, range and learned mix as entering 5 from the start, with 4 kept as the open-raise control. Price ratios are not stored; they are recomputed from the hand's saved actions and the confirmed amounts, which piece C keeps with the hand (the slider and amount answers otherwise live in page params that the next action clears), so correcting an amount updates every answer it touches (a seat that folded to a bet into 12, estimated at 4 and later confirmed as 2, moves from a ratio of 0.70 to 0.44), and the test checks the mix matches clean entry after a reload. Each answer reads the board up to its own street from that one history, so a corrected flop retrains every answer in the hand on the corrected cards. That needs each card to keep its street, which piece C provides. The seat's range before the answer is recomputed from those cards and the hand's saved actions, as piece B narrows it, so no shown cards are needed. An answer whose board was never entered (the walk can go on after the player folds without one), and every hand saved before piece E, adds no record and is skipped. Tests: the weights are unchanged through New hand and a cold reload, undoing an answer removes its record, and correcting 2♣ to 2♥ on K♥7♥2♣ after a recorded call gives the same mix as entering 2♥ from the start, also when the turn and river were already entered. The seat sheet shows the learned level only when it flips an answer.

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
   values; an All-in counts as Big (Small on the river when you answer No to "More than half the
   pot?"). A known bucket comes first (a confirmed amount, or a price that proves Small or Big); while the size is unresolved the question is asked only when its answer would change the action, and the All-in
   stays Big only while it is unresolved and both buckets agree (a covered shove of 4 into 12 is Small with no question; piece C tests it beside the short-call case), and a bet on a street reached by the row, with no bucket, counts as Big. Piece B shows
   them and waits for you. Merging approves the method.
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

One, approved by Nathaniel on Dec 25 (open point 13): on the river from the row, after Yes to "Only you two left?" and
before a seat is picked, main shows piece H's chip once the price is set; the plan shows one only when every seat that
could have bet agrees, and otherwise asks which seat bet. Nothing else is cut. Every spot `after-flop.md` and `opponent-model.md` sent here is answered: betting first, a
made hand facing a bet, a raise faced, the river range from the model, ranges narrowed by earlier
streets, and bluffing by risk; presented hand and consistency; learning after-flop play; reading an
opponent's draw (goal 2), on the Table tab. The defend screen keeps the status it has today:
deferred, as `advisor-and-outs.md` left it when he merged that plan (PR 11). Open point 1 proposes
the Table tab answer for reading a draw meanwhile. Three or more players come in piece D, after the
multiway tables; until then every multiway spot keeps what main shows, including the outs answer
for a draw on the flop and turn, and after piece D a spot where only a possible answer would create a side pot keeps main's answer too. Shown cards at showdown were never asked for. The answer does not recommend a bet bigger than the pot (open point 5), which it never did; an opponent's overbet is still answered, as today. A raise over a raise gets no model
answer, since the game cannot play it yet, but keeps what main shows today (the outs answer for a
draw on the flop and turn); it is put to you as open point 9.
