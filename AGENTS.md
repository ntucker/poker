Read `GOALS.md` first: what Outs is for and who uses it.

Outs is an Expo app (Expo Router, TypeScript) for web and Android, built mobile-first. The web
build is a static export on GitHub Pages; there is no server.

## Checks

Run all of these before calling any task done. CI runs the same ones.

```sh
yarn check                       # format:check, lint, typecheck, unit tests
yarn export:web && yarn test:layout   # the exported site at phone and desktop sizes, dark and light
yarn check:native                # config plugins against Expo's Android template; regenerates android/
```

`check:native` deletes `android/` first: a stale one keeps the old template, where a plugin anchor
that Expo moved still matches.

Where Playwright's own browser can't be downloaded, point the layout check at a local Chromium
with `PLAYWRIGHT_CHROMIUM_PATH`.

## Choices to keep

- Expo changes with every SDK: before using an Expo or React Native API, read the docs for the
  installed major (`https://docs.expo.dev/versions/v<major>.0.0/`, major from `expo` in
  `package.json`), or the package's types when the docs can't be reached.
- Add packages with `npx expo install`, which picks versions that match the SDK
  (`EXPO_OFFLINE=1` when Expo's servers can't be reached). Prefer Expo's own modules; use no code
  or library that web or Android lacks. Yarn's release age gate stays on: when a version is
  quarantined, take the newest one that isn't.
- `android/` and `ios/` are generated and never committed: native behavior goes in
  `app.config.ts` and config plugins.
- Config plugins live in `plugins/`. The Android status and navigation bars belong to
  `plugins/withSystemBarsFollowScheme.ts`: don't set them with `StatusBar`.
- Routes live in `src/app/`; everything else goes outside it. The router runs every navigation
  in a transition; `src/navigation/transitions.ts` sets that before the router loads, so keep it
  the first import in `index.ts`.
- The first render is pre-rendered: it reads no window size, color scheme, search params or
  suspended data. Read those after hydration, as `src/theme/useScheme.ts` does.
- The export builds only paths known at build time. A page for anything the user types or makes
  (a hand, a board) takes it as a search param, read after the first render.
- A library that needs the DOM (a chart, a board) runs in an Expo DOM component, so Android keeps
  the feature.
- State: Reactive Data Client, on-device work included (`@data-client/endpoint` wraps local async
  work); no other state library. Read the matching `data-client-*` skill before writing, changing
  or debugging code that loads or changes data. After adding, removing or upgrading
  `@data-client/*` packages, run `yarn data-client-skills` and commit the skill links.
- UI: Silk (`@reactive/silk-native`), from tarballs in `vendor/` until it is on npm; rebuild them
  with `scripts/vendor-silk.sh`. Use Silk's components and theme tokens rather than hand-styled
  views.
- Colors: written in OKLCH, only in `src/brand/palette.ts`; everything else names a brand color
  or a Silk token. `brandColor()` turns one into the sRGB string React Native draws.
- The PNGs in `assets/` and `docs/brand/` are drawn by `yarn icons` from `src/brand/` and
  `src/theme/theme.ts`: rerun it after changing either, and never edit the PNGs by hand.
- When a task adds to or changes a screen, check everything on that screen about a hand or the
  table, existing parts included: name the choice each one changes (`GOALS.md`, "Show only what
  changes the decision"). A number or label that changes none goes behind a tap or out. An input
  that can't change the choice right now is shown disabled; one that never can is removed.
- UI rules: explanations live in tooltips (a tap on a phone), not text blocks; icons over text
  labels; each area of a screen has one way to change what it shows; motion is springs, and
  gestures run on the UI thread.
- A page writes its exact cards through `useCardWriter` (`src/hands/ui/`), puts back included,
  and runs a tap that changes them through other params (such as back to a starting hand)
  through its `elsewhere`, saying which cards show it done:
  page params show a write a render later, so a write from the cards on screen undoes one made
  just before it.
- Browser storage is shared with every site on the GitHub Pages origin: name every saved key with
  `storageKey()` from `src/storage/key.ts`, which adds the app's prefix and a PR preview's own.
- The generated after-flop data (`src/opponents/math/orders.json`, `player-policy.json`,
  `flop/`) is fingerprinted from its input data, not its code. A change to how
  `src/opponents/math/` deals, classes, plays or trains must raise `AFTER_FLOP_VERSION` and rerun
  `scripts/orders.ts` then `scripts/after-flop.ts`, or the staleness test stays green.
- The app reads a hand's after-flop table (`flop/<hand>.bin`) only through `getAfterFlopTable`,
  which loads that one file when asked; importing table data would bundle all 169. A change to
  the file layout in `src/opponents/math/tableFile.ts` raises its `TABLE_FILE_VERSION`.
- Camera card reading (`src/vision/`) runs one model exported twice: `public/models/cards.onnx`
  for the web and `assets/models/cards.tflite` (input 416) for Android, with the class names in
  `assets/models/cards.json`; swap the three together, and for a model that isn't YOLO also its
  `read` in `src/vision/model.ts` (a worklet: Android runs it on the camera thread). The web loads ONNX Runtime from
  `public/ort/`, symlinks into `node_modules` that `scripts/publish-pages.sh` copies with `cp -L`.
  On Android the camera sends CPU RGB frames that the worklet scales: the GPU resizer failed on
  every emulator frame, and the preview must stay a TextureView (`implementationMode="compatible"`)
  or overscroll stretch crashes it.
- Tests sit beside the code and import `describe`, `it` and `expect` from `@jest/globals`.
  Exception: every file in `src/app/` is a route (a test there breaks the static export), so a
  screen lives outside it and its route re-exports it. Screen tests mock `expo-router` (see
  `src/table/ui/TableScreen.test.tsx`): its `renderRouter` needs a `transformIgnorePatterns`
  change in `package.json`. Tests that render the card picker (`NextCardPicker`) also mock
  `src/vision/ui/CardCamera`, whose native modules Jest can't load.

When you work out a non-obvious procedure or trap, write it down briefly in the same task: in
this file, or where its topic lives with a link from here.

## Multi-agent projects

Agents working through a Claude project also follow `PROJECTS.md`.
