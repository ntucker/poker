// The after-flop tables ship as binary files (src/opponents/math/flop/*.bin) that the app reads
// on demand, so the bundler must treat them as assets rather than source.
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push('bin');

module.exports = config;
