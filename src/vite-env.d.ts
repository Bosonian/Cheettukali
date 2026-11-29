/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_GA_MEASUREMENT_ID?: string;
  readonly VITE_CF_ANALYTICS_TOKEN?: string;
  readonly VITE_ADSENSE_CLIENT?: string;
  readonly VITE_ADSENSE_SLOT_HOME?: string;
  readonly VITE_ADSENSE_SLOT_LOBBY?: string;
  readonly VITE_ADSENSE_SLOT_ROUND?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
