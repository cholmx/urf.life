// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { sanitizeHtml } from './sanitizeHtml';

describe('sanitizeHtml', () => {
  it('returns an empty string for falsy input', () => {
    expect(sanitizeHtml('')).toBe('');
    expect(sanitizeHtml(null)).toBe('');
  });

  it('strips script tags', () => {
    expect(sanitizeHtml('<p>Hi</p><script>alert(1)</script>')).toBe('<p>Hi</p>');
  });

  it('keeps target="_blank" on links but forces rel="noopener noreferrer" even when the source HTML omits it', () => {
    const result = sanitizeHtml('<a href="https://example.com" target="_blank">Register Here</a>');
    expect(result).toContain('target="_blank"');
    expect(result).toContain('rel="noopener noreferrer"');
  });

  it('overrides a source rel that is missing noopener/noreferrer', () => {
    const result = sanitizeHtml('<a href="https://example.com" target="_blank" rel="bogus">Link</a>');
    expect(result).toContain('rel="noopener noreferrer"');
    expect(result).not.toContain('rel="bogus"');
  });

  it('does not add rel to a link without target="_blank"', () => {
    const result = sanitizeHtml('<a href="https://example.com">Link</a>');
    expect(result).not.toContain('rel=');
  });
});
