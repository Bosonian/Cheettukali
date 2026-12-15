import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import QRCode from 'qrcode';
import { WebSocketServer } from 'ws';
import { ClientMessage, NetworkInfoResponse } from '../shared/protocol.js';
import { RoomManager } from './roomManager.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT ?? 3000);
const CLIENT_PORT = Number(process.env.CLIENT_PORT ?? PORT);

function getLanIpv4Addresses(): string[] {
  const interfaces = os.networkInterfaces();
  const candidates: { address: string; priority: number }[] = [];

  for (const [name, addrs] of Object.entries(interfaces)) {
    if (!addrs) continue;
    for (const info of addrs) {
      if (info.family !== 'IPv4' || info.internal) continue;
      let priority = 3;
      if (info.address.startsWith('192.168.')) priority = 0;
      else if (info.address.startsWith('10.')) priority = 1;
      else if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(info.address)) priority = 2;
      if (/^(wl|wlan|wi-fi|en0)/i.test(name)) priority -= 0.5;
      candidates.push({ address: info.address, priority });
    }
  }

  return candidates
    .sort((a, b) => a.priority - b.priority)
    .map((c) => c.address);
}

function getNetworkUrls(): { lanUrls: string[]; primaryUrl: string } {
  const ips = getLanIpv4Addresses();
  const lanUrls = ips.map((ip) => `http://${ip}:${CLIENT_PORT}`);
  const primaryUrl = lanUrls[0] ?? `http://localhost:${CLIENT_PORT}`;
  return { lanUrls, primaryUrl };
}

const app = express();
app.use(express.json());

const roomManager = new RoomManager(() => getNetworkUrls().primaryUrl);

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, brand: 'turup', timestamp: Date.now() });
});

app.get('/api/geo', (_req, res) => {
  res.json({ country: null, region: null, city: null, suggestedLocale: null });
});

app.get('/api/network-info', async (_req, res) => {
  const { lanUrls, primaryUrl } = getNetworkUrls();
  let qrSvg: string | undefined;
  try {
    qrSvg = await QRCode.toString(primaryUrl, {
      type: 'svg',
      margin: 1,
      width: 180,
      color: { dark: '#0b2d22', light: '#ffffff' },
    });
  } catch {
    qrSvg = undefined;
  }

  const payload: NetworkInfoResponse = {
    port: CLIENT_PORT,
    lanUrls,
    primaryUrl,
    qrSvg,
  };
  res.json(payload);
});

app.get('/api/rooms', (_req, res) => {
  res.json({ rooms: roomManager.listOpenRooms() });
});

// Serve built PWA static assets if present (dist/ at project root)
const distCandidates = [
  path.resolve(__dirname, '../dist'),
  path.resolve(__dirname, '../../dist'),
];
const distDir = distCandidates.find((dir) => fs.existsSync(path.join(dir, 'index.html')));

if (distDir) {
  app.use(
    express.static(distDir, {
      extensions:['html'],
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('sw.js') || filePath.endsWith('manifest.webmanifest')) {
          res.setHeader('Cache-Control', 'no-cache');
        }
      },
    })
  );
  app.get('*', (_req, res) => {
    res.status(404).sendFile(path.join(distDir, '404.html'));
  });
}

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws) => {
  ws.on('message', (data) => {
    try {
      const parsed = JSON.parse(data.toString()) as ClientMessage;
      void roomManager.handleMessage(ws, parsed);
    } catch {
      ws.send(JSON.stringify({ type: 'error', message: 'Invalid JSON payload.' }));
    }
  });

  ws.on('close', () => {
    roomManager.handleDisconnect(ws);
  });

  ws.on('error', () => {
    roomManager.handleDisconnect(ws);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  const { lanUrls, primaryUrl } = getNetworkUrls();
  console.log('\n╔══════════════════════════════════════════════════════════╗');
  console.log('║         Cheettukali — Local Wi-Fi Card Game PWA          ║');
  console.log('╚══════════════════════════════════════════════════════════╝');
  console.log(`  Local:   http://localhost:${PORT}`);
  if (lanUrls.length > 0) {
    for (const url of lanUrls) {
      console.log(`  Wi-Fi:   ${url}`);
    }
    console.log(`\n  Share ${primaryUrl} with friends on the same Wi-Fi!\n`);
  } else {
    console.log('  Wi-Fi:   No external LAN interface detected (localhost only).\n');
  }
});
