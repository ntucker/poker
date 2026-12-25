import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { parseCards } from '../exactCards';
import { NextCardPicker } from './NextCardPicker';

// The camera needs native modules Jest doesn't have.
jest.mock('../../vision/ui/CardCamera', () => ({ CardCamera: () => null }));

const HOLE = parseCards('AsKs');

function picker(board: string) {
  return <NextCardPicker hole={HOLE} board={parseCards(board)} boardCards={4} onCards={() => {}} />;
}

describe('NextCardPicker', () => {
  it('closes the camera once every card is in, and leaves it closed when one is put back', async () => {
    const { rerender } = await render(picker('2c3d4h'));
    const camera = () => screen.queryByRole('switch', { name: 'Read cards with the camera' });
    await fireEvent.press(camera()!);
    expect(camera()).toBeChecked();
    await rerender(picker('2c3d4h5s'));
    expect(camera()).toBeNull();
    await rerender(picker('2c3d4h'));
    expect(camera()).not.toBeChecked();
  });
});
