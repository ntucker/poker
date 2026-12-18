# Player model: how folds, calls and raises change hand evaluation

Status: Nathaniel approved this whole plan as the decided plan on 2026-12-16. Moved here from the project files on 2026-12-17 (`after-flop.md`, "How the plans were reconciled"); a line a later decision replaced says so where it stands. Read this before building anything in Outs (ntucker/poker) that evaluates a hand against opponents: the hand categorizer, the pre-flop advisor, the outs estimator.

## Decided by Nathaniel

- An opponent's action never has a hardcoded meaning. A fold, call or raise changes the evaluation only through that player's profile.
- A profile maps a player's actions to the hands they likely hold. There is a default profile that does the obvious reasonable things (raises AA, folds 72 offsuit). The user can treat a player differently, for example a new player or one trying to deceive.
- Folded players' likely hands count too (folders probably held low cards), again through their profile, never as a fixed rule.
- State has two levels:
  - Game state: lasts across hands. Total players, and each player's profile.
  - Round state: resets each hand. Who is still in, shown as "in of total", and what each player did at each stage (pre-flop, flop, turn, river). Built before the flop by `advisor-and-outs.md` piece F; the flop, turn and river by `after-flop.md`.
- The sequence of a player's actions in a round is evidence of hand type: drawing to an out versus already holding the best hand.
- Current read: the user's judgment of a player for this hand only. It is independent of the profile and adjusts what that player is assumed to hold.
- For possibly deceitful players, consider what hand their actions present, whether that presentation is consistent across the round, and every hand that could make sense of the behavior. The app narrows these to a few possibilities for the user to consider.
- The full table state arrives with the pre-flop advisor. The categorizer, advisor and outs estimator share one implementation of these concepts.
- Verdict once actions are entered (2026-12-16): show both a fast-read label (Play / Mid / Junk) and the full numbers under it, the user's win rate beside the win rate the pot odds require. The label is derived from those numbers. Superseded on answer screens later the same day by one chip and one line (`ux-principle.md`, decision 2, his acceptance); Play / Mid / Junk stays on the Hands screens.
- The categorizer grid stays static, driven by player count only. Live table tracking lives in the advisor (2026-12-16).
- Players are anonymous seats for one session in the first version. Saved named players are a follow-up, not in the first version (2026-12-16).
- Earlier decisions still apply: math is stored or computed separately from the UI that displays it, and table-side controls stay quick to use.

## Working design

Approved with the plan on 2026-12-16, but written by the planner, not dictated by Nathaniel. Where building shows one of these is wrong or underspecified, ask him instead of guessing. They answer the gaps an independent review found on 2026-12-10.

Model

- Each opponent has a weight for every possible two-card holding. Each action multiplies the weights by how likely that holding would take that action in that situation. A profile is that likelihood table. Dials (share of hands played, share raised, trickiness) are a shortcut that generates it; name the hand ordering the dials use.
- An action is recorded with its context: type relative to the bet faced (check, call, bet, raise, re-raise, all-in), a coarse size, and acting order from the button. A stage holds an ordered list of actions, not one per player. The data shape has this from the first build even where the UI does not ask for it yet.
- Presented hand = what the default profile would hold given the same actions. Consistency = how much of that presented hand survives the player's whole timeline. Trickiness = how much weight stays on hands that contradict the presentation (bluffs, slow-plays).
- Current read moves trickiness for one player for one hand: "weaker than it looks" adds weight to bluffs, "stronger than it looks" to slow-plays, the middle changes nothing. It has no effect on a player with no actions.
- Strangers start on the default profile. The no-information preset is named "Ignore actions" and is equivalent to removing folders and dealing random hands to everyone else.
- Folders' cards: first measure how many tiers this changes at 6 and 9 players. If few, apply it as a cheap correction and let folds be entered as a count.

Output

- Per opponent: the few most likely kinds of hand (for example big pair, completed flush, bluff), each with its share and the user's win rate against it, plus the consistency of what the player presents.
- How the label is cut from the two numbers (for example Play when the win rate clearly exceeds the required one) is not yet set. With no actions entered, the categorizer's current tiers stand unchanged.

Scope and build order

- Minimal input: tap only players who call or raise; untouched players count as folded when the stage advances; undo; the user's own seat is set once and the button advances each hand. Superseded: Nathaniel chose live entry, one seat at a time in betting order, with "Rest fold" (`ux-principle.md`, 2026-12-16, later).
- Post-flop interpretation (made hand versus draw, multi-stage conditioning) gets its own plan with the outs estimator and reuses the per-holding weights. The walk that records those stages is `after-flop.md`; the interpretation is that plan's follow-up, after `opponent-model.md` piece B.

Engineering

- Simulation samples by weight (no rejection sampling), enumerates exactly where cheap (one opponent; turn and river), runs off the render path, and has a stated time budget and error.
- Tests use seeded randomness and reference cases with exact answers. The stored tables in src/hands/math/ check only the no-information case.

## Additions 2026-12-16: adversarial play ("keep them honest")

From Nathaniel in the planning thread. Not yet reviewed or approved as a build plan, and merging this file does not approve this section: the first list is his intent, the second is the planner's proposed way to compute it. Since then `opponent-model.md` (approved 2026-12-17) turned per-action trust and the current read into numbers, and sent risk-sensitive bluffing to the after-flop advice that follows `after-flop.md`.

Nathaniel's intent

- Predict every hand a player could hold from their behaviour, combined with the user's read of how trustworthy each action is. The read applies per action, not only per hand.
- Factor in how likely they are to bluff given what they stand to lose, so the app punishes high-risk plays harder.
- The app's stance is adversarial: the user wins more by exploiting what each opponent actually does, not by playing a balanced strategy.

Proposed design

- Trust per action: each recorded action carries a trust level (believe it, unsure, doubt it), default from the profile. It scales how strongly that action reweights the holdings, replacing the single per-hand read where the user sets it.
- Risk-sensitive bluffing: a profile's bluff share is a function of what the bet risks (bet compared with the pot, and with the player's remaining chips), not one constant. Most players bluff less as the cost rises; the profile says how much less.
- Two reference lines for any bet b into pot P:
  - The honest share: if bluffs are exactly b / (P + 2b) of the hands that bet this way, calling and folding earn the same. More bluffs than that and calling wins; fewer and folding wins.
  - Keeping them honest: if the user folds more than b / (P + b) of the time against this bet, the opponent profits by bluffing with anything.
- Output follows the decision-boundary principle: "Seat 4 needs to be bluffing more than 25% of the time for a call to win; your read puts it at about 40%: call." The app asks for a trust read only when it can move the estimate across that line.
- Stack size enters only as a coarse question (is this bet a large part of their chips?) and only when the answer can flip the decision.

### Resolution proposed 2026-12-16: "punish high-risk plays" is not a preference

Facing a big bet, the right answer follows from one fact about the bettor: how often they bluff at that size. Call when your chance of winning against the hands they bet with is above call / (pot after your call); otherwise fold. So there is no call-more versus fold-more setting. The configurable part is per player: a "bluffs big" level in the profile (app default: rarely, as most casual players), which the user can change and which shown hands at showdown can update. Nathaniel asked for it to be configurable if there is no single correct answer; this is the planner's proposal for how, not yet confirmed by him.
