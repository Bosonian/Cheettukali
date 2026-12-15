import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react(), {
    name:'offline-manifest',
    writeBundle(_,bundle){
      const assets=Object.keys(bundle).filter(file=>file.startsWith('assets/')).map(file=>'/'+file);
      const html=readFileSync('dist/index.html','utf8');
      const hash=createHash('sha256').update(html+assets.join()).digest('hex').slice(0,16);
      const entry=assets.filter(file=>html.includes(file));
      const sw=readFileSync('public/sw.js','utf8').replace('__VERSION__',hash).replace('/* ENTRY */',JSON.stringify(entry).slice(1,-1));
      writeFileSync('dist/sw.js',sw);
      writeFileSync('dist/offline.json',JSON.stringify({cache:'turup-pwa-'+hash,assets}));
    }
  }],
  server: {
    host: true,
    port: 5173,
    proxy: {
      '/api': 'http://localhost:3000',
      '/ws': {
        target: 'ws://localhost:3000',
        ws: true
      }
    }
  },
  build: {
    outDir: 'dist',
    sourcemap: false
  }
});
