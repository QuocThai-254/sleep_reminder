import { defineConfig, type Plugin } from 'vite';

// The config runs in Node; declare the Node globals it needs instead of depending on @types/node.
declare const process: {
  env: Record<string, string | undefined>;
  getBuiltinModule(id: 'node:fs'): {
    rmSync(path: string, options: { recursive: boolean; force: boolean }): void;
  };
};

/** Build targets (ARCHITECTURE §12): `web` (default, local web preview) or `android` (Capacitor). */
const TARGETS = ['web', 'android'] as const;
type Target = (typeof TARGETS)[number];

function resolveTarget(value: string | undefined): Target {
  const target = value === undefined || value === '' ? 'web' : value;
  const known: readonly string[] = TARGETS;
  if (!known.includes(target)) {
    throw new Error(`VITE_TARGET must be "web" or "android", got "${target}".`);
  }
  return target as Target;
}

/**
 * Files of public/ that only the web preview uses. Inside the Android WebView nothing shows a favicon or
 * reads a web app manifest: the launcher, splash and notification icons are native resources (android/).
 */
export const WEB_ONLY_PUBLIC_FILES = ['icons', 'manifest.webmanifest'] as const;

/** `<link>` lines of index.html for the favicon, the iOS home-screen icon and the web app manifest. */
const WEB_APP_LINK =
  /^[ \t]*<link\b[^>]*\brel="(?:icon|apple-touch-icon|manifest)"[^>]*>[ \t]*\r?\n?/gim;

/** index.html without the favicon, iOS home-screen icon and web app manifest links. */
export const withoutWebAppLinks = (html: string): string => html.replace(WEB_APP_LINK, '');

/** Android build: leaves the web-only files of public/ and the links to them out of the APK. */
function androidWithoutWebAppFiles(): Plugin {
  return {
    name: 'sr:android-without-web-app-files',
    apply: 'build',
    transformIndexHtml: withoutWebAppLinks,
    writeBundle(options) {
      // Vite copied public/ into the output directory before the bundle was written.
      const fs = process.getBuiltinModule('node:fs');
      for (const name of WEB_ONLY_PUBLIC_FILES) {
        fs.rmSync(`${options.dir}/${name}`, { recursive: true, force: true });
      }
    },
  };
}

const target = resolveTarget(process.env.VITE_TARGET);

export default defineConfig({
  // Relative asset URLs: the same build works from any folder, in `vite preview` and inside Capacitor.
  base: './',
  define: {
    // Static replacement so `import.meta.env.VITE_TARGET === 'android'` strips web-only code (debug panel).
    'import.meta.env.VITE_TARGET': JSON.stringify(target),
  },
  plugins: target === 'android' ? [androidWithoutWebAppFiles()] : [],
  // Local only (AGENTS.md §9): never bind to other interfaces; fixed ports, fail if busy.
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
  build: { sourcemap: false },
});
