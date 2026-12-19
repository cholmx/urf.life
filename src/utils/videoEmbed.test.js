import { describe, it, expect } from 'vitest';
import { getVideoEmbedUrl } from './videoEmbed';

describe('getVideoEmbedUrl', () => {
  it('converts a YouTube watch link', () => {
    expect(getVideoEmbedUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe(
      'https://www.youtube.com/embed/dQw4w9WgXcQ'
    );
  });

  it('extracts the src from a pasted iframe embed snippet', () => {
    expect(
      getVideoEmbedUrl('<iframe width="640" height="360" src="https://my.pcloud.com/embed/abc123" frameborder="0"></iframe>')
    ).toBe('https://my.pcloud.com/embed/abc123');
  });

  it('extracts the src from a single-quoted iframe embed snippet', () => {
    expect(
      getVideoEmbedUrl("<iframe src='https://my.pcloud.com/embed/xyz789'></iframe>")
    ).toBe('https://my.pcloud.com/embed/xyz789');
  });

  it('returns a bare non-YouTube link as-is', () => {
    expect(getVideoEmbedUrl('https://my.pcloud.com/publink/show?code=abc')).toBe(
      'https://my.pcloud.com/publink/show?code=abc'
    );
  });

  it('returns null for empty or null input', () => {
    expect(getVideoEmbedUrl('')).toBeNull();
    expect(getVideoEmbedUrl(null)).toBeNull();
  });

  it('refuses a javascript: URL smuggled in an iframe snippet', () => {
    expect(getVideoEmbedUrl('<iframe src="javascript:alert(1)"></iframe>')).toBeNull();
  });

  it('refuses a bare javascript: URL', () => {
    expect(getVideoEmbedUrl('javascript:alert(1)')).toBeNull();
  });
});
