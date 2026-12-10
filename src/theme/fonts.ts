/**
 * The Inter faces the app draws with, keyed by CSS weight, named as
 * `@expo-google-fonts/inter` names them. Android builds them into the app
 * (app.config.ts) and the web loads them at runtime (app/_layout.tsx); a
 * weight missing here draws as a neighbouring face.
 */
export const INTER_FACES = {
  400: '400Regular',
  500: '500Medium',
  600: '600SemiBold',
  700: '700Bold',
  800: '800ExtraBold',
} as const;

export type InterFace = (typeof INTER_FACES)[keyof typeof INTER_FACES];

/** Each face with its weight, the shape expo-font's font definitions take. */
export function interDefinitions<Path>(pathOf: (face: InterFace) => Path) {
  return Object.entries(INTER_FACES).map(([weight, face]) => ({
    path: pathOf(face),
    weight: Number(weight),
  }));
}
