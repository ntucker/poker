import { Asset } from 'expo-asset';

/** The bytes of a file the app ships as an asset (`require('./x.bin')`), fetched when first needed. */
export async function readBundledFile(assetId: number): Promise<ArrayBuffer> {
  const response = await fetch(Asset.fromModule(assetId).uri);
  if (!response.ok) throw new Error(`${response.status} fetching ${response.url}`);
  return response.arrayBuffer();
}
