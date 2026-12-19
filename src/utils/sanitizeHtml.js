import DOMPurify from 'dompurify';

// Force rel="noopener noreferrer" onto any target="_blank" link that
// survives sanitizing, rather than trusting it to already be there -
// RichTextEditor has no link-insertion tool at all, so any target="_blank"
// can only arrive via raw pasted HTML with no guarantee it carries the rel
// that actually mitigates the reverse-tabnabbing risk target="_blank"
// poses on its own. Registered once at module load (DOMPurify hooks are
// global, not per-call).
DOMPurify.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName === 'A' && node.getAttribute('target') === '_blank') {
    node.setAttribute('rel', 'noopener noreferrer');
  }
});

// Wraps admin-authored rich text (from RichTextEditor) for safe use with
// dangerouslySetInnerHTML. Writes to these fields now require an
// authenticated admin session, but sanitizing on render is still cheap
// insurance: it means a compromised admin session, or rich content pasted
// from an untrusted source, can't inject a script into a page every public
// visitor loads.
export const sanitizeHtml = (html) => {
  if (!html) return '';
  // DOMPurify strips target by default; allow it back for links (e.g. the
  // Happenings script's "Register Here" links) - the hook above is what
  // actually makes that safe, by forcing rel="noopener noreferrer"
  // alongside it rather than trusting the source HTML to have set it.
  return DOMPurify.sanitize(html, {ADD_ATTR: ['target']});
};
