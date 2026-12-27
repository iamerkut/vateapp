/// <reference types="vite/client" />
interface ImportMetaEnv {
  /** App builds only: server address and, for the closed test site, "user:password". */
  readonly VITE_API_ORIGIN?: string;
  readonly VITE_SITE_AUTH?: string;
}
