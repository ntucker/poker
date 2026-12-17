/**
 * Pages the layout test opens besides every page the export built: answer states reached
 * through search params, which the export can't list. A piece that adds an answer state adds
 * its URL here.
 */
export const LAYOUT_URLS: readonly string[] = [
  '/outs?draw=flush',
  '/outs/hand?hole=Ah9h&board=Kh7h2c&pot=150&call=50',
  '/outs/hand?hole=Ah9h&board=Kh7h2c',
  '/outs/hand?hole=9h8h&board=7h6h5c',
];
