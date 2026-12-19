import { getYouTubeEmbedUrl } from './youtube';
import { isSafeUrl } from './isSafeUrl';

// Resolves whatever staff paste into a week's Video field into a URL safe
// to use as an <iframe src>. Three shapes, tried in order:
//
// 1. A full <iframe ...></iframe> snippet - pCloud (and most other
//    services) don't publish a documented "embed URL" pattern the way
//    YouTube does; instead, sharing a video from pCloud's Public Folder
//    and choosing its own "Embed" option (next to "Get Link") hands back
//    a ready-made iframe snippet. Pulling the src straight out of that
//    snippet means this never has to guess at - or keep up with - pCloud's
//    own URL format, and the same approach works for any other service
//    that only offers an embed snippet rather than a bare embeddable link.
// 2. A YouTube watch/share link - auto-converted the same way it always
//    has been (getYouTubeEmbedUrl).
// 3. Anything else - used as-is. Covers a service that hands out a bare
//    embeddable link directly (no iframe snippet needed).
export function getVideoEmbedUrl(input) {
  if (!input) return null;
  const iframeSrcMatch = input.match(/<iframe[^>]*\ssrc=["']([^"']+)["']/i);
  if (iframeSrcMatch) return isSafeUrl(iframeSrcMatch[1]) ? iframeSrcMatch[1] : null;
  return getYouTubeEmbedUrl(input);
}
