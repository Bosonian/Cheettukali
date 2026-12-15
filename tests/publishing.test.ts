import { expect, it } from 'vitest';
import { approvedCheckout } from '../src/components/Support.js';
import { features } from '../shared/features.js';
import { readFileSync, readdirSync } from 'node:fs';
it('ships no active payment or ad product', () => {
  expect(features.ads || features.support || features.voiceChat).toBe(false);
  expect(approvedCheckout('https://buy.stripe.com/test')).toBe(true);
  for (const link of [
    'http://buy.stripe.com',
    'https://buy.stripe.com.example.org',
    'javascript:alert(1)',
    '',
  ])
    expect(approvedCheckout(link)).toBe(false);
});
it('keeps canonical guides readable without Google tags', () => {
  for (const file of readdirSync('public/games').filter((f) => f.endsWith('.html'))) {
    const html = readFileSync('public/games/' + file, 'utf8');
    expect(html).toContain(
      'href="https://turup.app/games/' + (file === 'index.html' ? '' : file.replace('.html', '')) + '"',
    );
    expect(html).toContain('<h1>');
    expect(html).not.toMatch(/googletagmanager|adsbygoogle/);
    for (const match of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g))
      expect(JSON.parse(match[1])['@type']).toBeTruthy();
  }
});
