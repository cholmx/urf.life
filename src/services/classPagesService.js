import supabase from '../lib/supabase';

const BUCKET_NAME = 'class-downloads';

// Lowercase letters/numbers/hyphens only - matches the UNIQUE slug
// column in class_pages_portal123 and what /classes/:slug can actually
// route on. Collapses runs of invalid characters/whitespace to a
// single hyphen rather than rejecting them outright, so typing a
// normal title still produces a usable suggestion.
export function slugify(value) {
  return (value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function isValidSlug(slug) {
  return /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug || '');
}

export async function getClassPages() {
  const { data, error } = await supabase
    .from('class_pages_portal123')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data;
}

export async function getClassPageBySlug(slug) {
  const { data, error } = await supabase
    .from('class_pages_portal123')
    .select('*')
    .eq('slug', slug)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function createClassPage({ title, slug, description }) {
  const { data, error } = await supabase
    .from('class_pages_portal123')
    .insert({ title, slug, description: description || '' })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function updateClassPage(id, patch) {
  const { data, error } = await supabase
    .from('class_pages_portal123')
    .update(patch)
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function deleteClassPage(id) {
  const { error } = await supabase.from('class_pages_portal123').delete().eq('id', id);
  if (error) throw error;
}

export async function getWeeks(classPageId) {
  const { data, error } = await supabase
    .from('class_weeks_portal123')
    .select('*')
    .eq('class_page_id', classPageId)
    .order('display_order', { ascending: true })
    .order('week_number', { ascending: true });
  if (error) throw error;
  return data;
}

export async function getWeekByNumber(classPageId, weekNumber) {
  const { data, error } = await supabase
    .from('class_weeks_portal123')
    .select('*')
    .eq('class_page_id', classPageId)
    .eq('week_number', weekNumber)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function createWeek(classPageId, { weekNumber, title, content, videoUrl, audioUrl, audioStoragePath, displayOrder }) {
  const { data, error } = await supabase
    .from('class_weeks_portal123')
    .insert({
      class_page_id: classPageId,
      week_number: weekNumber,
      title,
      content: content || '',
      video_url: videoUrl || null,
      audio_url: audioUrl || null,
      audio_storage_path: audioStoragePath || null,
      display_order: displayOrder ?? weekNumber,
    })
    .select()
    .single();
  if (error) throw error;
  return data;
}

// Reuses the class-downloads bucket (already public, already has the
// right storage.objects policies) rather than a separate audio bucket -
// a week's audio file isn't conceptually different from a curriculum
// download, just played instead of downloaded.
export async function uploadWeekAudio(classPageId, file) {
  const fileExt = file.name.split('.').pop();
  const fileName = `${Date.now()}-${crypto.randomUUID()}.${fileExt}`;
  const storagePath = `${classPageId}/audio/${fileName}`;

  const { error: uploadError } = await supabase.storage
    .from(BUCKET_NAME)
    .upload(storagePath, file, { cacheControl: '3600', upsert: false });
  if (uploadError) throw uploadError;

  const { data: { publicUrl } } = supabase.storage.from(BUCKET_NAME).getPublicUrl(storagePath);
  return { url: publicUrl, storagePath };
}

export async function deleteWeekAudio(storagePath) {
  if (!storagePath) return;
  await supabase.storage.from(BUCKET_NAME).remove([storagePath]);
}

export async function updateWeek(id, patch) {
  const { data, error } = await supabase
    .from('class_weeks_portal123')
    .update(patch)
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function deleteWeek(id) {
  const { error } = await supabase.from('class_weeks_portal123').delete().eq('id', id);
  if (error) throw error;
}

// Class-level downloads only (shown on the class's own main page) - a
// week's own files (see getWeekFiles) live in this same table but are
// excluded here via week_id being null, the same way they're excluded
// from the class main page's own Downloads section.
export async function getDownloads(classPageId) {
  const { data, error } = await supabase
    .from('class_downloads_portal123')
    .select('*')
    .eq('class_page_id', classPageId)
    .is('week_id', null)
    .order('display_order', { ascending: true })
    .order('created_at', { ascending: true });
  if (error) throw error;
  return data;
}

export async function getWeekFiles(weekId) {
  const { data, error } = await supabase
    .from('class_downloads_portal123')
    .select('*')
    .eq('week_id', weekId)
    .order('display_order', { ascending: true })
    .order('created_at', { ascending: true });
  if (error) throw error;
  return data;
}

// weekId is optional - omitted (or null), this is a class-level download;
// set, it belongs to that one week instead (see getWeekFiles above).
export async function uploadDownload(classPageId, file, label, displayOrder, weekId = null) {
  const fileExt = file.name.split('.').pop();
  const fileName = `${Date.now()}-${crypto.randomUUID()}.${fileExt}`;
  const storagePath = weekId
    ? `${classPageId}/weeks/${weekId}/${fileName}`
    : `${classPageId}/${fileName}`;

  const { error: uploadError } = await supabase.storage
    .from(BUCKET_NAME)
    .upload(storagePath, file, { cacheControl: '3600', upsert: false });
  if (uploadError) throw uploadError;

  const { data: { publicUrl } } = supabase.storage.from(BUCKET_NAME).getPublicUrl(storagePath);

  const { data, error } = await supabase
    .from('class_downloads_portal123')
    .insert({
      class_page_id: classPageId,
      week_id: weekId,
      label: label || file.name,
      file_url: publicUrl,
      storage_path: storagePath,
      display_order: displayOrder ?? 0,
    })
    .select()
    .single();
  if (error) {
    // The file uploaded fine but the row describing it didn't - clean it
    // up rather than leaving it orphaned in the bucket forever. Best
    // effort: if this itself fails, the original DB error is still what
    // the caller needs to see.
    await supabase.storage.from(BUCKET_NAME).remove([storagePath]).catch(() => {});
    throw error;
  }
  return data;
}

export async function deleteDownload(id, storagePath) {
  // Delete the DB row first: if that fails, nothing has changed yet. The
  // old order (storage first) could leave a row pointing at a now-404
  // file if the DB delete then failed - this way the worst case is an
  // orphaned file with no row, not a broken reference with no file.
  const { error } = await supabase.from('class_downloads_portal123').delete().eq('id', id);
  if (error) throw error;
  if (storagePath) {
    const { error: storageError } = await supabase.storage.from(BUCKET_NAME).remove([storagePath]);
    if (storageError) console.error('Error removing storage file:', storageError);
  }
}
