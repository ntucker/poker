import { describe, expect, it } from '@jest/globals';

import { cameraStateText } from './cameraState';

describe('cameraStateText', () => {
  it('shows only the first line of an error', () => {
    const message = 'java.lang.Error: no model\n\tat Foo.bar(Foo.kt:1)';
    expect(cameraStateText({ kind: 'failed', message })).toBe(
      'The camera stopped: java.lang.Error: no model',
    );
  });

  it('shows how long a look takes once one has', () => {
    expect(cameraStateText({ kind: 'reading', secondsPerLook: 0.42 })).toBe(
      'Hold each card close · 0.4 s a look',
    );
  });
});
