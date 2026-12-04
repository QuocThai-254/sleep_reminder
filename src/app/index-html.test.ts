import { describe, expect, it } from 'vitest';
import indexHtml from '../../index.html?raw';

/** Files in `public/` (copied unchanged to the root of the build), as paths relative to `public/`. */
const PUBLIC = '../../public/';
const publicFiles = import.meta.glob<string>('../../public/**/*', {
  query: '?raw',
  import: 'default',
});
const publicPaths = Object.keys(publicFiles).map((key) => key.slice(PUBLIC.length));

/** The file in `public/` that a page-relative URL of index.html points at, or null. */
const publicFileOf = (href: string): string | null =>
  href.startsWith('./') ? href.slice(2).split(/[?#]/)[0]! : null;

const head = new DOMParser().parseFromString(indexHtml, 'text/html').head;
const links = (selector: string): string[] =>
  [...head.querySelectorAll<HTMLLinkElement>(selector)].map(
    (link) => link.getAttribute('href') ?? '',
  );

describe('index.html', () => {
  it('points the favicon, the iOS home-screen icon and the manifest at files of the build', () => {
    const hrefs = links('link[rel~="icon"], link[rel="apple-touch-icon"], link[rel="manifest"]');
    expect(links('link[rel~="icon"]')).toEqual(['./icons/icon-192.png']);
    expect(links('link[rel="apple-touch-icon"]')).toHaveLength(1);
    for (const href of hrefs) {
      // Relative, so the same build works in `vite preview` and inside Capacitor (base './').
      expect(publicPaths, `${href} is in public/`).toContain(publicFileOf(href));
    }
  });

  it('lists only manifest icons that exist', async () => {
    const manifest = JSON.parse(await publicFiles[`${PUBLIC}manifest.webmanifest`]!()) as {
      icons: { src: string }[];
    };
    expect(manifest.icons.length).toBeGreaterThan(0);
    for (const icon of manifest.icons) expect(publicPaths, icon.src).toContain(icon.src);
  });
});
