# Outs UX principle: decision boundaries only

Set by Nathaniel on 2026-12-16 as a defining principle of everything in the Outs UX. Check every screen, input and number against it. The rule itself is in `GOALS.md`; this file keeps the decisions he made with it. Moved here from the project files on 2026-12-17.

The player's decision is discrete: fold, call or raise, and how much to bet. Show and ask for only what can change that decision. Anything else is noise.

How to apply it:

1. Show the boundary, not the raw quantity. Say "call a bet up to a third of the pot", not only "you win 19%". Full numbers stay available under the fast-read answer, but the line where the action changes leads.
2. Ask for an input only when its answer can flip the decision. The app tests this itself: if every profile or read of a seat gives the same answer, say so and do not ask. If it flips, say which way ("fold if they are tight").
3. Make inputs only as fine as the boundaries. No five-step size picker when one line (over or under two thirds of the pot) decides it.
4. Labels follow the boundaries. Play clears the required win rate by more than the estimate's error, Junk misses by more than it, Mid is the band inside the error where either choice costs little.
5. State where a setting starts to matter. Example: "Mid at 7 or more players, Play at 6 or fewer".
6. Practice deals situations near the boundaries; obvious ones teach nothing.

Useful math: with pot P and win rate w, the largest bet worth calling is w x P / (1 - 2w). One card to come: 4 outs about a tenth of the pot, 8 outs a quarter, 9 outs a third, 12 outs half, 15 outs nearly the full pot. A bet b into pot P (the pot before the bet) needs a win rate of b / (P + 2b) to call. The largest-bet formula holds for w below 50%; at 50% or more any bet is worth calling.

A review question for any PR: for each thing on the screen, what decision does it change? If none, remove it or move it behind a tap.

## Decided 2026-12-16 (Nathaniel accepted three ideas from `plans/ux-ideas-2026-12-16.md` in the project files)

1. **One situation tap before the flop.** After the two cards, one tap answers "What happened before you?": Nobody in, Callers, A raise. Pre-flop answers come from a rule table (hand kind, situation, seat, player count) stored as data. This replaces the all-in win rate versus pot odds verdict for pre-flop lookups. The rule table's contents are not written yet; the mockup's "60 blinds" example is a placeholder. It also replaced seat-by-seat entry, until he chose live entry later the same day (below); the one-tap buttons stay as its shortcut.
2. **One chip, one line.** The answer chip shows an action (Fold, Check, Call, Bet, Raise). One line beside it states what would change the action. Numbers and reasons sit one tap behind. This supersedes the earlier "Play/Mid/Junk label plus both numbers" headline on answer screens. Play/Mid/Junk stays on the Hands screens.
3. **Outs as pot multiples.** Count the pot (everything you would win) in units of your call. Call when the pot is at least: flush draw 4, open-ended straight 5, inside straight 11, two high cards 7, 12 outs 3, 15 outs 2. These are rounded mnemonics: on the flop the exact one-card lines are 38/9 for a flush and 32/15 for 15 outs, so a pot of exactly 4 or 2 folds; the app compares with the exact line. Pre-flop sizes are in blinds. No percentages or pot fractions in headlines.

Still open then: whether the full table and player model move to an after-hand replay, named friends versus anonymous seats, a single hand-following screen, and the defend screen. Since settled: live entry, not replay (below); anonymous seats for now (`player-model.md`); the Table tab follows one hand through the river (`after-flop.md`). Still open: one screen that replaces the tabs (idea 10 of the UX ideas), and the defend screen.

## Decided 2026-12-16 (later): the table is entered live

Nathaniel chose live entry over after-hand replay. During a hand the app walks the table in betting order, one seat highlighted at a time, with three buttons (Fold, Check / Call, Bet / Raise) and a "Rest fold" shortcut. The answer chip updates as seats are entered and can use each player's profile ("Fold. If seat 4 raised a lot: call"). This makes Outs a live aid as well as a tutor, and keeps the player model in live play. Planner's assumption, not confirmed by him in words: the one-tap situation buttons (Nobody in / Callers / A raise) remain as a shortcut when he does not want to enter seats. He accepted it by merging `advisor-and-outs.md` (open point 2). Mockup: Choice-Live in the canvas.

## Decided 2026-12-16 (later): unset players explain themselves

Nathaniel: when no options are set for a player, the app explains which factors of that player influence the decision. Applied as: the answer states the assumption it used ("Assumes seat 4 rarely bluffs big"), then lists each player trait with the value that would flip the answer ("Bluffs when betting big? Often: CALL"). Traits that cannot change this answer are shown dimmed with "Same answer either way". Tapping a value sets it for that player. Per-player trait proposed by the planner (three levels: rarely / sometimes / often): bluffs when betting big; raises how often. Mockup: Advisor-Unset.
