/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_CAST_APP_ID?: string;
  readonly VITE_GA_MEASUREMENT_ID?: string;
  readonly VITE_CF_ANALYTICS_TOKEN?: string;
  readonly VITE_CHAYA_3?: string;
  readonly VITE_CHAYA_5?: string;
  readonly VITE_CHAYA_10?: string;
  readonly VITE_ADSENSE_CLIENT?: string;
  readonly VITE_ADSENSE_SLOT_GUIDE?: string;
  readonly VITE_ADSENSE_SLOT_HOME?: string;
  readonly VITE_ADSENSE_SLOT_LOBBY?: string;
  readonly VITE_ADSENSE_SLOT_ROUND?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
