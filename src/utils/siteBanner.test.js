// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { isBannerLive, bannerHref, renderBannerDetails } from './siteBanner';

const banner = (o = {}) => ({ is_active: true, message: 'Hi', start_date: null, end_date: null, ...o });

describe('isBannerLive', () => {
  it('requires active and a message', () => {
    expect(isBannerLive(banner(), '2026-12-26')).toBe(true);
    expect(isBannerLive(banner({ is_active: false }), '2026-12-26')).toBe(false);
    expect(isBannerLive(banner({ message: '  ' }), '2026-12-26')).toBe(false);
    expect(isBannerLive(null, '2026-12-26')).toBe(false);
  });

  it('honors start and end dates inclusively', () => {
    const b = banner({ start_date: '2026-12-24', end_date: '2026-12-26' });
    expect(isBannerLive(b, '2026-12-23')).toBe(false);
    expect(isBannerLive(b, '2026-12-24')).toBe(true);
    expect(isBannerLive(b, '2026-12-26')).toBe(true);
    expect(isBannerLive(b, '2026-12-27')).toBe(false);
  });
});

describe('bannerHref', () => {
  it('turns an internal path into a hash route and leaves external links alone', () => {
    expect(bannerHref('/events')).toBe('/#/events');
    expect(bannerHref('https://example.com/x')).toBe('https://example.com/x');
  });
});

describe('renderBannerDetails', () => {
  it('renders bold, italic, headings, lists, and links', () => {
    const html = renderBannerDetails('## Hours\n\nOpen **9-5** and *Saturdays*.\n\n- One\n- Two\n\n[Info](https://example.com) and [Events](/events)');
    expect(html).toContain('<h4>Hours</h4>');
    expect(html).toContain('<strong>9-5</strong>');
    expect(html).toContain('<em>Saturdays</em>');
    expect(html).toContain('<ul><li>One</li><li>Two</li></ul>');
    expect(html).toContain('href="https://example.com"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('href="/#/events"');
  });

  it('escapes raw HTML and refuses javascript: links', () => {
    const html = renderBannerDetails('<script>alert(1)</script> [x](javascript:alert(1)) <img src=x onerror=alert(1)>');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('href="javascript');
  });

  it('returns empty for blank input', () => {
    expect(renderBannerDetails('')).toBe('');
    expect(renderBannerDetails('  \n ')).toBe('');
  });
});
