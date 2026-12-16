# Outs: goals

Outs is a poker tutor for a player who knows the rules and wants to make better decisions.
An "out" is a card that completes your hand.

## What it teaches

1. **Which medium starting hands to play before the flop.** Strong hands (high pairs, face
   cards, suited aces) and weak hands (low, unconnected, unsuited cards) are easy calls. Medium
   hands are the hard ones: QJ, low suited connectors such as 7♠8♠, low pairs such as 4♣4♦.
   Outs teaches when to play them and how much to put in.
2. **How to ballpark the odds of hitting a straight or flush after the flop**, when you are one
   card short, both for your own draws and for reading an opponent's.

## Show only what changes the decision

This is the defining rule of every screen. The player's choice is discrete: fold, call or raise,
and how much to bet. Outs shows and asks for only what can change that choice; anything else is
noise.

- **Lead with the boundary, not the raw number.** "Call a bet up to a third of the pot" comes
  before "you win 19%". The full numbers stay one tap away.
- **Ask only when the answer can flip the choice.** If every read of a player gives the same
  answer, say so and don't ask. If it flips, say which way ("fold if they are tight").
- **Make inputs only as fine as the boundaries.** One choice (over or under two thirds of the
  pot) beats a five-step size picker when that one line decides it.
- **Labels follow the boundaries.** Play and Junk clear or miss the needed win rate by more than
  the estimate's error; Mid is the band inside the error, where either choice costs little.
- **Say where a setting starts to matter**, such as "Mid at 7 or more players, Play at 6 or
  fewer".
- **Practice deals hands near the boundaries.** Obvious ones teach nothing.

## Who it is for

One player learning at the table or between sessions: mostly on a phone, sometimes on a desktop
browser.

## Platforms

- Web first, mobile-first layout, with desktop web supported.
- Android, as an APK built from every merge to `main`.
- No iOS for now.

## Look

Themed from the owner's own chip set: numbers first, calm, with both a dark mode (black felt,
teal accent) and a light mode (cream, mauve accent). Colors are written in OKLCH. The logo is the
"missing chip": chips seen edge-on in a row with one empty slot.

## No server

Every calculation and lesson runs on the device, and progress stays on that device. Accounts or
syncing between devices would need a server and are out of scope until the owner asks for them.
