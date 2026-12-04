import { defineConfig } from 'vite';

// The config runs in Node; declare the one Node global it needs instead of depending on @types/node.
declare const process: { env: Record<string, string | undefined> };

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

export default defineConfig({
  // Relative asset URLs: the same build works from any folder, in `vite preview` and inside Capacitor.
  base: './',
  define: {
    // Static replacement so `import.meta.env.VITE_TARGET === 'android'` strips web-only code (debug panel).
    'import.meta.env.VITE_TARGET': JSON.stringify(resolveTarget(process.env.VITE_TARGET)),
  },
  // Local only (AGENTS.md §9): never bind to other interfaces; fixed ports, fail if busy.
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
  build: { sourcemap: false },
});
