/** What the camera is doing, for the line under its view. */
export type CameraState =
  | { readonly kind: 'starting' }
  | { readonly kind: 'loading' }
  /** `secondsPerLook` is how long the last frame took to read, once one has. */
  | { readonly kind: 'reading'; readonly secondsPerLook?: number }
  | { readonly kind: 'blocked' }
  /** The browser can't say when a video frame arrives, so the camera never starts. */
  | { readonly kind: 'unsupported' }
  | { readonly kind: 'failed'; readonly message: string };

/**
 * What the camera is doing, without the look timing: it changes only when the state does. While
 * it reads, that is `hint`, what to show it.
 */
export function cameraStateText(state: CameraState, hint: string): string {
  switch (state.kind) {
    case 'starting':
      return 'Starting the camera…';
    case 'loading':
      return 'Loading the card reader…';
    case 'reading':
      return hint;
    case 'unsupported':
      return 'This browser is too old to read cards: update it';
    case 'blocked':
      return 'Camera access is off: allow it to read cards';
    case 'failed':
      // A native error can carry its whole stack trace; its first line says what went wrong.
      return `The camera stopped: ${state.message.split('\n')[0]}`;
  }
}

/** How long the last look took, once one has: it changes with every look. */
export function lookTimeText(state: CameraState): string | undefined {
  if (state.kind !== 'reading' || state.secondsPerLook === undefined) return undefined;
  return `${state.secondsPerLook.toFixed(1)} s a look`;
}

/** What an error says. Native rejections are often plain `{ code, message }` objects, not Errors. */
export function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message;
  const message = (error as { message?: unknown } | null)?.message;
  return typeof message === 'string' ? message : String(error);
}
