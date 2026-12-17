import { useRouter } from 'expo-router';

import { useSearchParam } from '../../navigation/useSearchParam';
import { formatPick, parsePick, type Pick } from '../pick';

/** The cards picked on this page, kept in its `hand` search param, and the way to change them. */
export function usePickParam(): readonly [Pick, (next: Pick) => void] {
  const router = useRouter();
  const pick = parsePick(useSearchParam('hand'));
  const setPick = (next: Pick) => router.setParams({ hand: formatPick(next) || undefined });
  return [pick, setPick];
}
