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

## Device checks

Check on an Android phone any change to native behavior: the app config, a package with native
code, gestures, fonts, icons or the splash screen. Web-only and logic changes need no device
check.
