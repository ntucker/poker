/** The centred square of a `width` by `height` frame: what the model sees of it. */
export function centreSquare(width: number, height: number) {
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
