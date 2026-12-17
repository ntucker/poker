import { describe, expect, it } from '@jest/globals';

import { addSystemBarsCode } from './withSystemBarsFollowScheme';

// The parts of Expo SDK 58's generated MainActivity.kt that the plugin anchors on.
const TEMPLATE = `package com.ntucker.outs

import android.os.Build
import android.os.Bundle

import com.facebook.react.ReactActivity

class MainActivity : ReactActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(null)
  }

  override fun getMainComponentName(): String = "main"
}
`;

describe('addSystemBarsCode', () => {
  const added = addSystemBarsCode(TEMPLATE);

  it('imports what it uses after the imports it anchors on', () => {
    expect(added).toMatch(
      /import android\.os\.Bundle\n.*\nimport android\.content\.res\.Configuration\nimport androidx\.core\.view\.WindowInsetsControllerCompat\n/,
    );
  });

  it('matches the bars at launch, after the activity is created', () => {
    expect(added).toMatch(/super\.onCreate\(null\)\n.*\n {4}matchSystemBarsToScheme\(\)\n/);
  });

  it('matches them again on each configuration change, dark only when the device says night', () => {
    expect(added).toMatch(
      /class MainActivity : ReactActivity\(\) \{\n.*\n {2}override fun onConfigurationChanged/,
    );
    expect(added).toContain('val light = night != Configuration.UI_MODE_NIGHT_YES');
    expect(added).toContain('isAppearanceLightStatusBars = light');
    expect(added).toContain('isAppearanceLightNavigationBars = light');
  });

  it('changes nothing when run again', () => {
    expect(addSystemBarsCode(added)).toBe(added);
  });

  it('fails when a place it anchors on is gone', () => {
    expect(() => addSystemBarsCode(TEMPLATE.replace('super.onCreate(null)', ''))).toThrow();
  });
});
