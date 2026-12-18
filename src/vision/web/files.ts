const BASE = process.env.EXPO_BASE_URL ?? '';

/** The web's copy of the card model, served with the site. */
export const ONNX_MODEL_URL = `${BASE}/models/cards.onnx`;

/** Where the ONNX Runtime for the web is served from: its script and WebAssembly files. */
export const ORT_URL = `${BASE}/ort/`;
