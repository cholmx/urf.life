const MONTHS = {
  JANUARY: 1, FEBRUARY: 2, MARCH: 3, APRIL: 4, MAY: 5, JUNE: 6,
  JULY: 7, AUGUST: 8, SEPTEMBER: 9, OCTOBER: 10, NOVEMBER: 11, DECEMBER: 12
};

// Parses the bulk-import .txt format into devotional row objects. Pure
// function (no Supabase dependency) so it can be unit tested directly.
export const parseDevotionalFile = (text) => {
  const devotionals = [];
  const sections = text.split(/\n\s*\n/).filter(section => section.trim() !== '');
  let currentDevotional = null;

  for (const section of sections) {
    const lines = section.split('\n').map(line => line.trim()).filter(line => line !== '');
    if (lines.length === 0) continue;

    const firstLine = lines[0];
    const dateMatch = firstLine.match(/^(JANUARY|FEBRUARY|MARCH|APRIL|MAY|JUNE|JULY|AUGUST|SEPTEMBER|OCTOBER|NOVEMBER|DECEMBER)\s+(\d+):\s*(.+)$/i);

    if (dateMatch) {
      if (currentDevotional) {
        devotionals.push(currentDevotional);
      }

      const [, month, day, title] = dateMatch;
      const monthNum = MONTHS[month.toUpperCase()];
      const dayNum = parseInt(day, 10);
      const currentYear = new Date().getFullYear();
      const dateStr = `${currentYear}-${monthNum.toString().padStart(2, '0')}-${day.padStart(2, '0')}`;

      // A typo like "FEBRUARY 30" would otherwise parse into a calendar-
      // invalid date, surfacing later only as an opaque Postgres date-cast
      // error far from the actual mistake in the import file. Validate by
      // round-tripping through a real Date: an invalid day rolls into the
      // next month, which a month mismatch catches. Skip the entry (and,
      // by leaving currentDevotional unset, its body lines too) rather
      // than importing a wrong or rejected date.
      const check = new Date(currentYear, monthNum - 1, dayNum);
      if (check.getMonth() !== monthNum - 1 || check.getDate() !== dayNum) {
        currentDevotional = null;
        continue;
      }

      currentDevotional = {
        devotional_date: dateStr,
        title: title.trim(),
        subtitle: '',
        scripture_reference: '',
        content: '',
        response: '',
        prayer: ''
      };
    } else if (currentDevotional) {
      const content = lines.join('\n');

      if (content.toLowerCase().startsWith('response:')) {
        currentDevotional.response = content.substring(9).trim();
      } else if (content.toLowerCase().startsWith('prayer:')) {
        currentDevotional.prayer = content.substring(7).trim();
      } else if (!currentDevotional.subtitle && lines.length === 1) {
        currentDevotional.subtitle = content;
      } else if (!currentDevotional.scripture_reference && lines.length === 1 && content.includes(':')) {
        currentDevotional.scripture_reference = content;
      } else if (currentDevotional.content) {
        currentDevotional.content += '\n\n' + content;
      } else {
        currentDevotional.content = content;
      }
    }
  }

  if (currentDevotional) {
    devotionals.push(currentDevotional);
  }

  return devotionals;
};
