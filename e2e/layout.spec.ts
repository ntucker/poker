import { existsSync, readdirSync } from 'node:fs';

import { expect, test, type Page } from '@playwright/test';

import { LAYOUT_URLS } from '../src/testing/layoutUrls';

/** Every page the export built, by its path, and the answer states listed beside the code. */
const pages = readdirSync('dist', { recursive: true })
  .map(String)
  .filter((file) => file.endsWith('.html') && !file.startsWith('_') && !file.includes('+not-found'))
  .map((file) => '/' + file.replace(/(^|\/)index\.html$/, '').replace(/\.html$/, ''))
  .concat(LAYOUT_URLS.map(withFolderSlash));

/**
 * `/outs?draw=flush` as `/outs/?draw=flush` when the page exported as a folder: `expo serve`
 * redirects a folder to its slash and drops the search params on the way.
 */
function withFolderSlash(url: string): string {
  const [path = '', query = ''] = url.split('?');
  const folder = existsSync(`dist${path}/index.html`) && !path.endsWith('/');
  return `${path}${folder ? '/' : ''}${query ? `?${query}` : ''}`;
}

interface Box {
  /** Which text node the box belongs to: its own lines never count as overlapping. */
  readonly textNode: number;
  readonly text: string;
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/**
 * Makes the screen tall enough that nothing scrolls, so text below the fold is checked too and
 * text scrolled under the tab bar doesn't read as overlapping it.
 */
async function showEverything(page: Page): Promise<void> {
  const hidden = await page.evaluate(() =>
    Math.max(
      0,
      ...Array.from(document.querySelectorAll('*'))
        .filter((box) => /auto|scroll/.test(getComputedStyle(box).overflowY))
        .map((box) => box.scrollHeight - box.clientHeight),
    ),
  );
  const size = page.viewportSize();
  if (hidden > 0 && size) await page.setViewportSize({ ...size, height: size.height + hidden });
}

/** Layout faults on the page as it is drawn now; empty when it fits. */
async function layoutFaults(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const faults: string[] = [];
    const width = window.innerWidth;
    if (document.documentElement.scrollWidth > width) {
      faults.push(`page is ${document.documentElement.scrollWidth}px wide on a ${width}px screen`);
    }
    const boxes: Box[] = [];
    let textNodes = 0;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent?.trim();
      const parent = node.parentElement;
      if (!text || !parent || parent.closest('[aria-hidden="true"]')) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const r = range.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      // One box per line, so a wrapped run of text beside a bold word isn't one big rectangle.
      for (const line of range.getClientRects()) {
        boxes.push({
          textNode: textNodes,
          text,
          left: line.left,
          top: line.top,
          right: line.right,
          bottom: line.bottom,
        });
      }
      textNodes++;
      if (r.left < 0 || r.right > width + 0.5) faults.push(`"${text}" runs off the screen`);
      if (
        parent.scrollWidth > parent.clientWidth + 1 &&
        getComputedStyle(parent).overflow !== 'visible'
      ) {
        faults.push(`"${text}" is clipped`);
      }
    }
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i]!;
        const b = boxes[j]!;
        const overlap =
          a.textNode !== b.textNode &&
          Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
          Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
        if (overlap) faults.push(`"${a.text}" overlaps "${b.text}"`);
      }
    }
    return faults;
  });
}

for (const path of pages) {
  for (const colorScheme of ['dark', 'light'] as const) {
    test(`${path} fits the screen (${colorScheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      await showEverything(page);
      expect(await layoutFaults(page)).toEqual([]);
    });
  }
}
