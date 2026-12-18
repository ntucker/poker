// Learn more: https://docs.expo.dev/guides/customizing-metro
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// The Android card model ships inside the app as an asset.
config.resolver.assetExts.push('tflite');

module.exports = config;
