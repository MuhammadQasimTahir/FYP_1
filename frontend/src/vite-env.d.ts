/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Optional API origin. Empty (the default) means same origin, through the dev proxy or nginx. */
  readonly VITE_API_BASE?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
