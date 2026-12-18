import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';

/**
 * The bytes of a file the app ships as an asset (`require('./x.bin')`), read when first needed.
 * On Android the asset is copied out of the APK into the cache first.
 */
export async function readBundledFile(assetId: number): Promise<ArrayBuffer> {
  const asset = await Asset.fromModule(assetId).downloadAsync();
  if (!asset.localUri) throw new Error(`asset ${asset.name} has no local file`);
  return new File(asset.localUri).arrayBuffer();
}
