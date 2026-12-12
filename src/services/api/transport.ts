import { isTauri } from '@tauri-apps/api/core'
import { fetch as nativeFetch } from '@tauri-apps/plugin-http'

/**
 * In the browser this is the normal fetch, so the static web build keeps working.
 * Inside the Tauri shell requests go through Rust, which is not subject to CORS
 * and supports arbitrary user-configured provider endpoints.
 */
export const transportFetch: typeof fetch = isTauri()
  ? (nativeFetch as typeof fetch)
  : globalThis.fetch.bind(globalThis)
