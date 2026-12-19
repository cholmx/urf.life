import { describe, it, expect } from 'vitest';
import { isSafeUrl } from './isSafeUrl';

describe('isSafeUrl', () => {
  it('allows plain http(s) URLs', () => {
    expect(isSafeUrl('https://example.com/page')).toBe(true);
    expect(isSafeUrl('http://example.com')).toBe(true);
  });

  it('allows internal relative paths', () => {
    expect(isSafeUrl('/resources')).toBe(true);
    expect(isSafeUrl('/classes/foundation-2')).toBe(true);
  });

  it('rejects javascript: and other dangerous schemes', () => {
    expect(isSafeUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isSafeUrl('vbscript:msgbox(1)')).toBe(false);
  });

  it('rejects protocol-relative URLs that could point off-site', () => {
    expect(isSafeUrl('//evil.example.com')).toBe(false);
  });

  it('rejects empty, null, or non-string input', () => {
    expect(isSafeUrl('')).toBe(false);
    expect(isSafeUrl(null)).toBe(false);
    expect(isSafeUrl(undefined)).toBe(false);
    expect(isSafeUrl(42)).toBe(false);
  });
});
