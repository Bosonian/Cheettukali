import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { features } from './shared/features.js';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'offline-manifest',
      writeBundle(_, bundle) {
        const assets = Object.keys(bundle)
          .filter((file) => file.startsWith('assets/'))
          .map((file) => '/' + file);
        const env = loadEnv('production', process.cwd());
        const client = env.VITE_ADSENSE_CLIENT,
          slot = env.VITE_ADSENSE_SLOT_GUIDE;
        if (features.ads && /^ca-pub-\d{16}$/.test(client) && /^\d+$/.test(slot)) {
          const guide = 'dist/games/28-card-game.html';
          const ad =
            '<aside data-guide-slot="' +
            slot +
            '" data-client="' +
            client +
            '" style="margin:64px 0"></aside><script defer src="/editorial.js"></script>';
          writeFileSync(guide, readFileSync(guide, 'utf8').replace('<h2>Pro 28', ad + '<h2>Pro 28'));
        }
        const html = readFileSync('dist/index.html', 'utf8');
        if (features.party) {
          mkdirSync('dist/tv', { recursive: true });
          const tvPage = html
            .replace(/<title>.*?<\/title>/, '<title>Turup · TV</title><meta name="robots" content="noindex,nofollow">')
            .replace(/<script type="application\/ld\+json">.*?<\/script>/s, '')
            .replace(/<link rel="canonical".*?\/>/, '');
          writeFileSync('dist/tv/index.html', tvPage);
          if (features.googleCast) {
            mkdirSync('dist/tv/cast', { recursive: true });
            writeFileSync('dist/tv/cast/index.html', tvPage);
          }
        }
        for (const [path, title, description] of [
          [
            'learn/28',
            'Learn 28 at the table',
            'Practise bidding, hidden trump and scoring through twelve decisions in English and Malayalam.',
          ],
          [
            'daily',
            'Daily 28 challenge',
            'Answer five card puzzles. Everyone sees the same set until midnight UTC. Your first answers stay on this device.',
          ],
        ]) {
          const url = 'https://turup.app/' + path + '/';
          const page = html
            .replace(/<title>.*?<\/title>/, '<title>' + title + ' · Turup</title>')
            .replace(/<meta\s+(name="(description|twitter:.*?")|property="og:.*?").*?\/>/gs, '')
            .replace(/<script type="application\/ld\+json">.*?<\/script>/s, '')
            .replace(
              /<link rel="canonical".*?\/>/,
              '<link rel="canonical" href="' +
                url +
                '"><meta name="description" content="' +
                description +
                '"><meta property="og:title" content="' +
                title +
                '"><meta property="og:url" content="' +
                url +
                '"><meta property="og:description" content="' +
                description +
                '"><meta property="og:image" content="https://turup.app/icons/og-turup.jpg">',
            )
            .replace(/<h1>.*?<\/p>/s, '<h1>' + title + '</h1><p>' + description + '</p>');
          mkdirSync('dist/' + path, { recursive: true });
          writeFileSync('dist/' + path + '/index.html', page);
        }
        const hash = createHash('sha256')
          .update(html + assets.join())
          .digest('hex')
          .slice(0, 16);
        const entry = assets.filter((file) => html.includes(file));
        const sw = readFileSync('public/sw.js', 'utf8')
          .replace('__VERSION__', hash)
          .replace('/* ENTRY */', JSON.stringify(entry).slice(1, -1));
        writeFileSync('dist/sw.js', sw);
        writeFileSync(
          'dist/offline.json',
          JSON.stringify({
            cache: 'turup-pwa-' + hash,
            assets: [...assets, '/fonts/NotoSansMalayalam-Regular.ttf'],
          }),
        );
      },
    },
  ],
  server: {
    host: true,
    port: 5173,
    proxy: {
      '/api': 'http://localhost:3000',
      '/ws': {
        target: 'ws://localhost:3000',
        ws: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
