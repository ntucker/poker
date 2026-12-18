/** What the camera is doing, for the line under its view. */
export type CameraState =
  | { readonly kind: 'starting' }
  | { readonly kind: 'loading' }
  /** `secondsPerLook` is how long the last frame took to read, once one has. */
  | { readonly kind: 'reading'; readonly secondsPerLook?: number }
  | { readonly kind: 'blocked' }
  | { readonly kind: 'failed'; readonly message: string };

export function cameraStateText(state: CameraState): string {
  switch (state.kind) {
    case 'starting':
      return 'Starting the camera…';
    case 'loading':
      return 'Loading the card reader…';
    case 'reading':
      return state.secondsPerLook === undefined
        ? 'Hold each card close'
        : `Hold each card close · ${state.secondsPerLook.toFixed(1)} s a look`;
    case 'blocked':
      return 'Camera access is off: allow it to read cards';
    case 'failed':
      return `The camera stopped: ${state.message}`;
  }
}

/**
 * Looks at most this often. Cards sit still, so a few looks a second read them; more would
 * only heat the phone.
 */
export const LOOK_EVERY_MS = 300;
