import type { PixelFormat } from 'react-native-vision-camera';

/** The centred square of a `width` by `height` frame: what the model sees of it. */
export function centreSquare(width: number, height: number) {
  'worklet';
  const side = Math.min(width, height);
  return { x: (width - side) / 2, y: (height - side) / 2, side };
}

/**
 * Writes RGBA pixels into `planes` as the model's input: three planes (red, green, blue), each
 * value scaled to 0..1. `planes` holds three values per pixel.
 */
export function writePlanes(rgba: Uint8ClampedArray, planes: Float32Array) {
  const pixels = planes.length / 3;
  for (let i = 0; i < pixels; i++) {
    planes[i] = rgba[i * 4]! / 255;
    planes[pixels + i] = rgba[i * 4 + 1]! / 255;
    planes[2 * pixels + i] = rgba[i * 4 + 2]! / 255;
  }
}

/** A frame of four-byte pixels, as the camera hands it over. */
export interface FourBytePixels {
  readonly bytes: Uint8Array;
  readonly width: number;
  readonly height: number;
  /** Bytes from the start of one row to the next; rows can carry padding. */
  readonly bytesPerRow: number;
  /** Where red sits in each pixel: first (RGBA) or third (BGRA). */
  readonly order: 'rgba' | 'bgra';
}

/** Where red sits in a camera frame's pixels, or undefined when they are not four-byte RGB. */
export function byteOrder(pixelFormat: PixelFormat): FourBytePixels['order'] | undefined {
  'worklet';
  if (pixelFormat === 'rgb-rgba-8-bit') return 'rgba';
  if (pixelFormat === 'rgb-bgra-8-bit') return 'bgra';
  return undefined;
}

/**
 * Scales the frame's centred square to `size` by `size` and returns it as the model's input:
 * red, green and blue for each pixel in turn, each scaled to 0..1. Takes the nearest pixel,
 * which is enough for card corners held up close.
 */
export function squareInput(frame: FourBytePixels, size: number): Float32Array<ArrayBuffer> {
  'worklet';
  const { bytes, bytesPerRow } = frame;
  const { x, y, side } = centreSquare(frame.width, frame.height);
  const red = frame.order === 'rgba' ? 0 : 2;
  const blue = 2 - red;
  const step = side / size;
  const input = new Float32Array(size * size * 3);
  let out = 0;
  for (let row = 0; row < size; row++) {
    const start = Math.floor(y + (row + 0.5) * step) * bytesPerRow;
    for (let column = 0; column < size; column++) {
      const at = start + Math.floor(x + (column + 0.5) * step) * 4;
      input[out++] = bytes[at + red]! / 255;
      input[out++] = bytes[at + 1]! / 255;
      input[out++] = bytes[at + blue]! / 255;
    }
  }
  return input;
}
