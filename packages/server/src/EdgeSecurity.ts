export const BASE_SECURITY_HEADERS: Readonly<Record<string, string>> = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'x-frame-options': 'DENY',
  'permissions-policy': 'camera=(self), microphone=(self), geolocation=()',
}

export const DOCUMENT_CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval' blob: https://cdn.jsdelivr.net https://cdnjs.cloudflare.com",
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob: data:",
  "font-src 'self' data:",
  "connect-src 'self' https://huggingface.co https://*.huggingface.co https://cdn-lfs.huggingface.co https://cdn-lfs-us-1.huggingface.co https://cdn-lfs.hf.co https://*.hf.co https://cdn.jsdelivr.net https://cdnjs.cloudflare.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ')

export const API_CSP = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'"

export const apiResponseHeaders = (
  correlationId: string,
  extra: Readonly<Record<string, string>> = {},
): Record<string, string> => ({
  ...BASE_SECURITY_HEADERS,
  'content-security-policy': API_CSP,
  'cache-control': 'no-store',
  'x-correlation-id': correlationId,
  ...extra,
})

const formatHeaderBlock = (path: string, headers: Readonly<Record<string, string>>): string =>
  [path, ...Object.entries(headers).map(([name, value]) => `  ${name}: ${value}`)].join('\n')

export const ASSET_HEADERS_FILE = [
  formatHeaderBlock('/*', {
    ...BASE_SECURITY_HEADERS,
    'content-security-policy': DOCUMENT_CSP,
  }),
  formatHeaderBlock('/', {
    'cache-control': 'no-cache',
  }),
  formatHeaderBlock('/index.html', {
    'cache-control': 'no-cache',
  }),
  formatHeaderBlock('/sw.js', {
    'cache-control': 'no-cache',
  }),
  formatHeaderBlock('/manifest.webmanifest', {
    'cache-control': 'no-cache',
  }),
  formatHeaderBlock('/assets/*', {
    'cache-control': 'public, max-age=31536000, immutable',
  }),
].join('\n\n')
