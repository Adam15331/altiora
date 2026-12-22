// @ts-check
/* ═══════════════════════════════════════════════════════════════
 * Altiora — calendar-export.js
 *
 * Builds the calendar (.ics) file and Google Calendar links. Pure: events
 * in, text out. No network, no DOM, no library. deadlines.js decides what
 * the events are: verified official dates and the student's own dates only,
 * never a typical window. main.js opens the file.
 *
 * Re-importing updates rather than duplicates: every event keeps its UID,
 * and SEQUENCE and LAST-MODIFIED rise with each export, so a calendar takes
 * the newer version.
 *
 * Browser: classic script, exposes `AltioraCalendar`.
 * Node (tests): module.exports.
 * ═══════════════════════════════════════════════════════════════ */

(function (/** @type {any} */ root) {
  const PRODID = '-//Altiora//Deadlines//EN';

  /**
   * All-day events: date and end are YYYYMMDD, end exclusive.
   * @typedef {{ uid: string, date: string, end: string, summary: string, description: string, category?: string }} CalEvent
   */

  /** RFC 5545 TEXT escaping. @param {string} s */
  const escapeText = s => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n');

  /**
   * Fold one content line at 75 octets (UTF-8), never inside a character;
   * continuation lines start with one space.
   * @param {string} line
   */
  function foldLine(line) {
    const enc = new TextEncoder();
    const parts = [];
    let cur = '', bytes = 0, limit = 75;
    for (const ch of line) {
      const n = enc.encode(ch).length;
      if (bytes + n > limit) { parts.push(cur); cur = ' '; bytes = 1; limit = 75; }
      cur += ch; bytes += n;
    }
    parts.push(cur);
    return parts.join('\r\n');
  }

  /** @param {Date} d */
  const utcStamp = d => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

  /**
   * The .ics file. CRLF line endings, folded, escaped.
   * @param {CalEvent[]} events @param {{ now: Date }} opts
   */
  function buildIcs(events, { now }) {
    const stamp = utcStamp(now);
    const sequence = Math.floor(now.getTime() / 60000);   // minutes: rises with every later export
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:${PRODID}`, 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
    for (const e of events) {
      lines.push(
        'BEGIN:VEVENT',
        `UID:${e.uid}`,
        `DTSTAMP:${stamp}`,
        `LAST-MODIFIED:${stamp}`,
        `SEQUENCE:${sequence}`,
        `DTSTART;VALUE=DATE:${e.date}`,
        `DTEND;VALUE=DATE:${e.end}`,
        `SUMMARY:${escapeText(e.summary)}`,
        `DESCRIPTION:${escapeText(e.description)}`,
        ...(e.category ? [`CATEGORIES:${escapeText(e.category)}`] : []),
        'TRANSP:TRANSPARENT',
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        'TRIGGER:-P7D',
        `DESCRIPTION:${escapeText(e.summary)}`,
        'END:VALARM',
        'END:VEVENT');
    }
    lines.push('END:VCALENDAR');
    return lines.map(foldLine).join('\r\n') + '\r\n';
  }

  /**
   * Google Calendar's pre-filled event link: same title, all-day date and description.
   * @param {CalEvent} e
   */
  function googleCalendarUrl(e) {
    // dates is two YYYYMMDD values (end exclusive) split by a literal "/".
    const q = [['action', 'TEMPLATE'], ['text', encodeURIComponent(e.summary)], ['dates', `${e.date}/${e.end}`],
      ['details', encodeURIComponent(e.description)]].map(([k, v]) => `${k}=${v}`).join('&');
    return `https://calendar.google.com/calendar/render?${q}`;
  }

  /**
   * How to open the file. Apple devices: navigate to a data: URL with
   * MIME type text/calendar and no download attribute, so Safari can hand
   * it to Calendar. Everyone else: download it with a dated file name.
   * @param {{ userAgent?: string, platform?: string, maxTouchPoints?: number }} nav
   * @returns {'data-url' | 'download'}
   */
  function openMethod(nav) {
    const ua = nav.userAgent ?? '';
    const iOS = /iPad|iPhone|iPod/.test(ua) || (nav.platform === 'MacIntel' && (nav.maxTouchPoints ?? 0) > 1);
    const macSafari = /Macintosh/.test(ua) && /Safari\//.test(ua) && !/Chrome|Chromium|CriOS|FxiOS|Edg|OPR|Firefox/.test(ua);
    return iOS || macSafari ? 'data-url' : 'download';
  }

  /** @param {string} ics */
  const dataUrl = ics => `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`;

  /** "altiora-calendar-YYYY-MM-DD.ics" @param {string} today YYYYMMDD */
  const fileName = today => `altiora-calendar-${today.slice(0, 4)}-${today.slice(4, 6)}-${today.slice(6, 8)}.ics`;

  const api = { buildIcs, googleCalendarUrl, openMethod, dataUrl, fileName, escapeText, foldLine, PRODID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AltioraCalendar = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
