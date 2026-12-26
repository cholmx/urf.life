import { sanitizeHtml } from './sanitizeHtml';

export const BANNER_MESSAGE_MAX = 240;

// The banner only shows from start_date through end_date inclusive (either
// may be empty = unbounded on that side). Dates are plain YYYY-MM-DD
// strings, so a string comparison against today's local date is exact.
export function isBannerLive(banner, today) {
  if (!banner || !banner.is_active || !banner.message?.trim()) return false;
  if (banner.start_date && today < banner.start_date) return false;
  if (banner.end_date && today > banner.end_date) return false;
  return true;
}

// The site uses HashRouter, so an internal path like "/events" has to
// become "/#/events" to actually land on that page.
export function bannerHref(url) {
  return url.startsWith('/') && !url.startsWith('//') ? `/#${url}` : url;
}

const escapeHtml = (s) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const renderInline = (text) =>
  escapeHtml(text)
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]*|\/(?!\/)[^\s)]*)\)/g, (_, label, url) => {
      const external = !url.startsWith('/');
      return `<a href="${bannerHref(url)}"${external ? ' target="_blank" rel="noopener noreferrer"' : ''}>${label}</a>`;
    })
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>');

// Renders the banner's "more text": a deliberately tiny Markdown subset
// (**bold**, *italic*, ## heading, - list, [text](link), blank line between
// paragraphs). Everything is HTML-escaped before any formatting is applied,
// then the result goes through sanitizeHtml as a second layer.
export function renderBannerDetails(markdown) {
  if (!markdown || !markdown.trim()) return '';
  const html = markdown
    .trim()
    .split(/\n\s*\n/)
    .map((block) => {
      const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
      if (lines.length === 0) return '';
      if (lines.length === 1 && lines[0].startsWith('## ')) {
        return `<h4>${renderInline(lines[0].slice(3))}</h4>`;
      }
      if (lines.every((l) => l.startsWith('- '))) {
        return `<ul>${lines.map((l) => `<li>${renderInline(l.slice(2))}</li>`).join('')}</ul>`;
      }
      return `<p>${lines.map(renderInline).join('<br>')}</p>`;
    })
    .join('');
  return sanitizeHtml(html);
}
