import { describe, expect, it, jest } from '@jest/globals';
import { renderHook } from '@testing-library/react-native';

import type { Card } from '../hands/cards';
import { useCardVotes } from './useCardVotes';

const NINE: Card = { rank: '9', suit: 'h' };

describe('useCardVotes', () => {
  it('reads a card once enough looks see it, and again with each look after', async () => {
    const onRead = jest.fn();
    const { result } = await renderHook(() => useCardVotes(onRead));
    [1, 2, 3].forEach(() => result.current([NINE]));
    expect(onRead).toHaveBeenCalledWith([NINE]);
    result.current([NINE]);
    expect(onRead).toHaveBeenCalledTimes(2);
  });

  it('drops a look that arrives after the camera closes', async () => {
    const onRead = jest.fn();
    const { result, unmount } = await renderHook(() => useCardVotes(onRead));
    const see = result.current;
    see([NINE]);
    see([NINE]);
    await unmount();
    // The third look was already on its way when the camera closed.
    see([NINE]);
    expect(onRead).not.toHaveBeenCalled();
  });
});
