export function assetUrl(path?: string): string {
  if (!path) return '';
  if (/^(https?:|data:|blob:|chrome-extension:)/i.test(path)) return path;
  const clean = path.startsWith('/') ? path : `/${path}`;
  if (typeof window !== 'undefined' && window.location.pathname.includes('/app/')) {
    return `.${clean}`;
  }
  return clean;
}
