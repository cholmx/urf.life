// Guards every place an admin-authored string becomes a navigable href or
// an iframe src: a javascript:/data:/vbscript: URL (or anything else with
// an unexpected scheme) should never make it through, even though reaching
// this requires admin-level access today - it's the one backstop against a
// compromised or careless admin account turning a content field into a
// click-to-execute link. Allows plain http(s) URLs and internal relative
// paths (e.g. "/resources"), rejects everything else, including
// protocol-relative ("//evil.example") paths that could point off-site.
export function isSafeUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('//')) return false;
  if (trimmed.startsWith('/')) return true;
  try {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost';
    const parsed = new URL(trimmed, origin);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
