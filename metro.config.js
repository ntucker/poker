// The after-flop tables ship as binary files (src/opponents/math/flop/*.bin) that the app reads
// on demand, and the Android card model (assets/models/cards.tflite) ships inside the app, so the
// bundler must treat both as assets rather than source.
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push('bin', 'tflite');

module.exports = config;
