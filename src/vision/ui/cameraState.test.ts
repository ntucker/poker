import { describe, expect, it } from '@jest/globals';

import { cameraStateText, lookTimeText } from './cameraState';

const HINT = 'Show only your cards first';

describe('cameraStateText', () => {
  it('shows only the first line of an error', () => {
    const message = 'java.lang.Error: no model\n\tat Foo.bar(Foo.kt:1)';
    expect(cameraStateText({ kind: 'failed', message }, HINT)).toBe(
      'The camera stopped: java.lang.Error: no model',
    );
  });

  it('keeps the look timing apart from the state, which only changes with it', () => {
    const reading = { kind: 'reading', secondsPerLook: 0.42 } as const;
    expect(cameraStateText(reading, HINT)).toBe(HINT);
    expect(lookTimeText(reading)).toBe('0.4 s a look');
    expect(lookTimeText({ kind: 'reading' })).toBeUndefined();
  });

  it('tells an old browser why it cannot read cards', () => {
    expect(cameraStateText({ kind: 'unsupported' }, HINT)).toBe(
      'This browser is too old to read cards: update it',
    );
  });
});
