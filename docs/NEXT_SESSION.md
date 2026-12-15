# Development handoff

Branch dev/game-night based on 4ec967f. Baseline complete. Next implement measurement and reliable discovery in src/utils/analytics.ts and src/hooks/useWifiClient.ts. See PRODUCT_AUDIT.md for issues and IMPLEMENTATION_ROADMAP.md for priorities. No failing baseline tests. npm ci, npm run dev for LAN, npm test, npm run typecheck, npm run build:worker then npx wrangler dev --local. VITE_GA_MEASUREMENT_ID optional. No secrets in docs. Production, payments and legal identity need owner approval.
