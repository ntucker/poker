# Outsmart (working name)

A poker tutor for web and Android, built with Expo so one codebase serves both.

It has three screens:

- **Pre-flop trainer.** You get a hand, a seat and the action before you, then choose fold, call or raise. The feedback explains the choice and shows the full 13×13 chart for that seat. A switch limits the drill to medium hands (QJ, small pairs, suited connectors).
- **Draw odds trainer.** Four questions per spot: how many outs you have, the chance to hit on the next card, whether to call the bet in front of you (with the expected value worked out), and how big a bet would price an opponent's draw out.
- **Cheat sheet.** Outs and pot-odds tables.

The ranges assume a 9-handed, 100-big-blind cash game and are simplified to be memorable. They live in `src/poker/preflop.ts`.

## Run it

```bash
npm install
npm run web        # browser
npm run android    # Android device or emulator via Expo Go
npm test           # poker math tests
npm run typecheck
```

Build an installable Android APK in the cloud with `npx eas-cli@latest build -p android --profile preview`.

## Layout

- `src/poker/`: the math, with no React imports (cards, hand ranges, outs, odds, pot odds, pre-flop advice).
- `src/app/`: screens (Expo Router; each file is a route).
- `src/ui/kit.tsx`: shared components and colors.
