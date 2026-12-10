import { accentOf, brandColor, type BrandColor } from '../brand/palette';
import { useScheme } from './useScheme';

/** A brand color, or `accent` for the one the scheme leads with. */
export type BrandName = BrandColor | 'accent';

/** The brand colors in the device's scheme: `color('felt')`, `color('shadow', 0.35)`. */
export function useBrand(): (name: BrandName, alpha?: number) => string {
  const scheme = useScheme();
  return (name, alpha) => brandColor(scheme, name === 'accent' ? accentOf[scheme] : name, alpha);
}
