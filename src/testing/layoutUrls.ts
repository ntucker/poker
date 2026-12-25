/**
 * Pages the layout test opens besides every page the export built: answer states reached
 * through search params, which the export can't list. A piece that adds an answer state adds
 * its URL here.
 */
export const LAYOUT_URLS: readonly string[] = [
  '/outs?draw=flush',
  '/outs/hand?hole=Ah9h&board=Kh7h2c&pot=3',
  '/outs/hand?hole=Ah9h&board=Kh7h2c',
  '/outs/hand?hole=9h8h&board=7h6h5c',
  '/outs/hand?hole=9s9d&board=Kh7h2c&pot=22.5',
  '/table?hand=QJs',
  '/table?hand=QJs&before=unopened',
  '/table?hand=55&before=raise',
  '/table?hand=QQ&before=raise',
  '/table?hand=QQ&before=raise&raiser=4',
  '/table?hand=AKo&before=callers&callers=2',
  '/table?street=flop',
  '/table?hand=98s&street=flop',
  '/table?hand=98s&street=turn&hole=9h8h&board=Kh7h2c',
  '/table?street=turn&hole=9h8h&board=Kh7h2c4d',
  '/table?street=flop&hole=Ah9h&board=Kh7h2c',
  '/table?street=flop&hole=Ah9h&board=Kh7h2c&pot=2.5',
  '/table?street=turn&hole=Ah9h&board=Kh7h2c4d&pot=3',
  '/table?street=flop&hole=AsKs&board=Kh7h2c',
  '/table?street=river',
  '/table?street=river&hole=AhQd&board=Kh7h2c4d9s',
  '/table?street=river&hole=AhQd&board=Kh7h2c4d9s&twoLeft=no',
  '/table?street=river&hole=AhQd&board=Kh7h2c4d9s&twoLeft=yes&pot=3',
  '/table?street=river&hole=AhQd&board=Kh7h2c4d9s&twoLeft=yes&bettor=3&pot=3',
];
