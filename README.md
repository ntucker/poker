# Outs

A poker tutor: which starting hands to play before the flop, and the odds of hitting your draw
after it. Mobile-first on the web, plus Android.

- Web: https://ntucker.github.io/poker/
- Android: [download outs.apk](https://github.com/ntucker/poker/releases/download/android-latest/outs.apk),
  rebuilt from every merge to `main`. Allow installs from your browser when Android asks.

## Run it locally

You need Node 22 or newer. Yarn comes through Corepack.

```sh
corepack enable
yarn install
yarn web          # dev server in the browser
yarn android      # on a connected phone or emulator (needs a development build)
```

Run the checks CI runs:

```sh
yarn check                            # format, lint, typecheck, unit tests
yarn export:web && yarn test:layout   # build the static site, then check its layout at phone sizes
yarn playwright install chromium      # once, before the first layout check
```

To see the site exactly as GitHub Pages serves it, run `yarn export:web` and then
`npx expo serve`.

## Contributing with Claude

To work on this repo through a Claude project on claude.ai:

1. Create a project and attach `ntucker/poker` (or your fork) and `reactive/silk`.
2. Install the [factory plugin](https://github.com/ntucker/user-kit/tree/main/factory).
3. Send this in the project chat, then paste the text the coordinator replies with into the project's instructions:

   ```text
   Set up this project: read .agents/projects/setup.md from main in ntucker/poker and follow it.
   ```

4. For checks on a phone, link your computer to the project.
