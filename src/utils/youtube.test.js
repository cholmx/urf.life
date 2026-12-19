import { describe, it, expect } from 'vitest';
import { getYouTubeEmbedUrl } from './youtube';

describe('getYouTubeEmbedUrl', () => {
  it('converts a watch link', () => {
    expect(getYouTubeEmbedUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe(
      'https://www.youtube.com/embed/dQw4w9WgXcQ'
    );
  });

  it('converts a watch link with extra query params', () => {
    expect(getYouTubeEmbedUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=30s')).toBe(
      'https://www.youtube.com/embed/dQw4w9WgXcQ'
    );
  });

  it('converts a youtu.be share link', () => {
    expect(getYouTubeEmbedUrl('https://youtu.be/dQw4w9WgXcQ')).toBe(
      'https://www.youtube.com/embed/dQw4w9WgXcQ'
    );
  });

  it('returns null for empty input', () => {
    expect(getYouTubeEmbedUrl('')).toBeNull();
    expect(getYouTubeEmbedUrl(null)).toBeNull();
  });

  it('refuses a javascript: URL that does not match the YouTube pattern', () => {
    expect(getYouTubeEmbedUrl('javascript:alert(1)')).toBeNull();
  });
});
