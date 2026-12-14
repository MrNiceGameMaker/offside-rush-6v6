import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { defineConfig, type Plugin, type ResolvedConfig } from 'vite';
import react from '@vitejs/plugin-react';

const startupAssets = [
  'manifest.webmanifest',
  'icon-192.png',
  'icon.svg',
  'apple-touch-icon.png',
  'assets/goal-giant-celebration.webp',
  'assets/goal-giant-celebration-mobile.webp',
  'assets/world-cup-trophy.webp',
  'assets/match-faces.webp',
  'assets/match-turns.webp',
  'fonts/game.css',
  'fonts/chakra-petch-600-latin.woff2',
  'fonts/chakra-petch-700-latin.woff2',
  'fonts/chakra-petch-700i-latin.woff2',
  'fonts/russo-one-400-latin.woff2',
];

function installedGameShell(): Plugin {
  let config: ResolvedConfig;
  return {
    name: 'installed-game-shell',
    apply: 'build',
    enforce: 'post',
    configResolved(resolved) {
      config = resolved;
    },
    async generateBundle(_options, bundle) {
      const index = bundle['index.html'];
      if (index?.type !== 'asset') this.error('The installed game needs the built index.html.');

      const template = await readFile(resolve(config.root, 'src/pwa/service-worker.js'), 'utf8');
      const buildFiles = Object.keys(bundle).filter(file => file !== 'index.html').sort();
      const versionHash = createHash('sha256').update(template).update(index.source).update(JSON.stringify(buildFiles));
      const publicFiles = await Promise.all(startupAssets.map(file => readFile(resolve(config.publicDir, file))));
      for (const file of publicFiles) versionHash.update(file);

      const version = versionHash.digest('hex').slice(0, 16);
      const page = `app-shell-${version}.html`;
      const files = [page, ...buildFiles, ...startupAssets];
      // A stable launch URL also works on the first visit, before the worker takes control.
      this.emitFile({ type: 'asset', fileName: 'play.html', source: index.source });
      this.emitFile({ type: 'asset', fileName: page, source: index.source });
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: `const APP_SHELL = ${JSON.stringify({ version, page, files })};\n${template}`,
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const portal = mode === 'crazygames';
  const portalHtml: Plugin = {
    name: 'crazygames-iframe-html',
    transformIndexHtml: html => html.replace(/<!-- standalone-app -->[\s\S]*?<!-- \/standalone-app -->/, ''),
  };
  return {
    base: './',
    plugins: [react(), portal ? portalHtml : installedGameShell()],
    build: { outDir: portal ? 'dist-crazygames' : 'dist' },
    server: { host: true, port: 5173 },
  };
});
