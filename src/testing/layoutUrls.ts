/**
 * Pages the layout test opens besides every page the export built: answer states reached
 * through search params, which the export can't list. A piece that adds an answer state adds
 * its URL here.
 */
// A page in a folder of its own takes the trailing slash: `expo serve` redirects `/outs` to
// `/outs/` and drops the search params on the way.
export const LAYOUT_URLS: readonly string[] = ['/outs/?draw=flush'];
