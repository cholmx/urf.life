// Sends the staff notification email for the three form types that share
// one configurable recipient list (contact, realm signup, table group
// signup) via Resend, replacing the Formspree POST these used to make
// directly from the browser. See send-rental-email for the one form that
// still has its own dedicated function (it emails the renter too, at an
// address only known at submission time).

import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// See send-rental-email's DEFAULT_FROM for why this fallback is safe to leave as-is.
const DEFAULT_FROM = 'Upper Room Fellowship <onboarding@resend.dev>';
const FALLBACK_NOTIFICATION_EMAIL = 'info@urfellowship.com';

function escapeHtml(s: unknown): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function emailShell(title: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:0;background:#F4F1E8;font-family:Georgia,'Times New Roman',serif;color:#1E1E21;">
  <div style="max-width:640px;margin:0 auto;padding:32px 24px;">
    <div style="text-align:center;margin-bottom:24px;">
      <div style="font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#83A682;font-weight:700;">Upper Room Fellowship</div>
    </div>
    <div style="background:#ffffff;border-radius:12px;padding:32px;box-shadow:0 2px 12px rgba(0,0,0,0.06);">
      ${bodyHtml}
    </div>
    <div style="text-align:center;margin-top:20px;font-size:12px;color:#8A8A8A;">
      Upper Room Fellowship &middot; 500 Sponseller Road, Columbiana, Ohio 44408
    </div>
  </div>
</body>
</html>`;
}

function detailRow(label: string, value: string): string {
  if (!value) return '';
  return `<tr>
    <td style="padding:6px 12px 6px 0;font-size:13px;color:#6B6B6B;white-space:nowrap;vertical-align:top;">${escapeHtml(label)}</td>
    <td style="padding:6px 0;font-size:14px;color:#1E1E21;">${value}</td>
  </tr>`;
}

function summaryTable(rows: string[]): string {
  return `<table style="width:100%;border-collapse:collapse;">${rows.join('')}</table>`;
}

// The subject line isn't run through escapeHtml like every field in
// bodyFor below (it's not HTML), but it still needs its own guard - a
// submitter can put anything in these fields, including newlines/control
// characters, which have no business in an email subject line.
function sanitizeSubjectPart(s: unknown): string {
  return Array.from(String(s ?? ''))
    .map((ch) => {
      const code = ch.codePointAt(0) ?? 0;
      return code < 0x20 || code === 0x7f ? ' ' : ch;
    })
    .join('')
    .trim();
}

function subjectFor(formType: string, d: Record<string, unknown>): string {
  switch (formType) {
    case 'contact':
      return `Contact Form: ${sanitizeSubjectPart(d.subject) || 'General Inquiry'}`;
    case 'realm':
      return `New Realm Registration: ${sanitizeSubjectPart(d.first_name)} ${sanitizeSubjectPart(d.last_name)}`;
    case 'table_group':
      return `Table Group Sign-up: ${sanitizeSubjectPart(d.first_name)} ${sanitizeSubjectPart(d.last_name)}`;
    default:
      return 'Church Portal Form Submission';
  }
}

function bodyFor(formType: string, d: Record<string, unknown>): string {
  switch (formType) {
    case 'contact':
      return `
        <h1 style="font-size:18px;margin:0 0 16px;color:#1E1E21;">New Contact Form Message</h1>
        ${summaryTable([
          detailRow('Name', escapeHtml(d.name)),
          detailRow('Email', escapeHtml(d.email)),
          detailRow('Phone', escapeHtml(d.phone as string) || 'Not provided'),
          detailRow('Subject', escapeHtml(d.subject as string) || 'Not provided'),
        ])}
        <div style="margin-top:16px;padding-top:16px;border-top:1px solid #E5E5E5;">
          <div style="font-size:13px;color:#6B6B6B;margin-bottom:4px;">Message</div>
          <p style="font-size:14px;line-height:1.6;color:#1E1E21;white-space:pre-wrap;margin:0;">${escapeHtml(d.message)}</p>
        </div>`;

    case 'realm': {
      const address = [d.address_line1, d.address_line2, [d.city, d.state, d.zip_code].filter(Boolean).join(', '), d.country]
        .filter(Boolean).map(escapeHtml).join('<br>');
      return `
        <h1 style="font-size:18px;margin:0 0 16px;color:#1E1E21;">New Realm Registration</h1>
        ${summaryTable([
          detailRow('Name', escapeHtml(`${d.first_name} ${d.last_name}`)),
          detailRow('Email', escapeHtml(d.email)),
          detailRow('Phone', escapeHtml(d.phone as string) || 'Not provided'),
          detailRow('Address', address || 'Not provided'),
          detailRow('Birthday', escapeHtml(d.birthday as string)),
          detailRow('Marital Status', escapeHtml(d.marital_status as string)),
          detailRow('Anniversary', escapeHtml(d.anniversary as string)),
        ])}`;
    }

    case 'table_group':
      return `
        <h1 style="font-size:18px;margin:0 0 16px;color:#1E1E21;">New Table Group Sign-up</h1>
        ${summaryTable([
          detailRow('Name', escapeHtml(`${d.first_name} ${d.last_name}`)),
          detailRow('Email', escapeHtml(d.email)),
          detailRow('Party Size', escapeHtml(String(d.party_size ?? ''))),
          detailRow('Unavailable Days', ((d.unavailable_days as string[]) || []).map(escapeHtml).join(', ') || 'None specified'),
        ])}`;

    default:
      return `<pre style="font-size:12px;white-space:pre-wrap;">${escapeHtml(JSON.stringify(d, null, 2))}</pre>`;
  }
}

async function sendViaResend(apiKey: string, from: string, to: string | string[], subject: string, html: string) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from, to, subject, html }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Resend error (${res.status}): ${text}`);
  }
  return res.json();
}

const VALID_FORM_TYPES = ['contact', 'realm', 'table_group'];

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const apiKey = Deno.env.get('RESEND_API_KEY');
    if (!apiKey) {
      return new Response(
        JSON.stringify({ error: 'RESEND_API_KEY not configured' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
    const from = Deno.env.get('RESEND_FROM_EMAIL') || DEFAULT_FROM;

    const { formType, ...formData } = await req.json();
    if (!VALID_FORM_TYPES.includes(formType)) {
      return new Response(
        JSON.stringify({ error: `Unknown or missing formType: ${formType}` }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );
    const { data: settings } = await supabaseAdmin
      .from('form_notification_settings_portal123')
      .select('notification_email')
      .limit(1)
      .maybeSingle();
    const notificationEmails = (settings?.notification_email || FALLBACK_NOTIFICATION_EMAIL)
      .split(',')
      .map((e: string) => e.trim())
      .filter(Boolean);

    const subject = subjectFor(formType, formData);
    const html = emailShell(subject, bodyFor(formType, formData));

    await sendViaResend(apiKey, from, notificationEmails, subject, html);

    return new Response(
      JSON.stringify({ success: true }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    console.error('send-form-email failed:', err);
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Unknown error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
