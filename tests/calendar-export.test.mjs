// @ts-check
// The calendar file (calendar-export.js), read back with an independent
// calendar parser (ical.js), plus the raw-format rules calendars are strict about.
// Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import ICAL from 'ical.js';
import { loadCourses } from '../scripts/lib/requirements-io.mjs';

const require = createRequire(import.meta.url);
/** @type {any} */ const C = require('../calendar-export.js');
/** @type {any} */ const D = require('../deadlines.js');
const official = require('../data/deadlines/2027.js');

const NOW = new Date('2026-11-15T11:00:00Z');
const course = (/** @type {string} */ id, /** @type {string[]} */ tests = []) => {
  const c = loadCourses().find(x => x.id === id);
  return { id, name: `${c.name}, ${c.university}`, country: c.country, university: c.university, tests, testsVerified: true, url: null };
};
const targets = [course('uk-law-lse', ['LNAT']), course('uk-maths-cambridge', ['TMUA', 'STEP']), course('uk-medicine-nottingham', ['UCAT'])];
const student = [{ id: 'dabc123', title: 'Reference request; Mr Khan, room 4\\B', date: '2026-12-01', courseId: 'uk-law-lse', done: false }];
const build = (/** @type {any} */ over = {}) => D.calendarEvents(D.buildDeadlines({ official, targets, student, applicationYear: 2026, today: '2026-11-15', ...over }).upcoming);
const parse = (/** @type {string} */ ics) => {
  const cal = new ICAL.Component(ICAL.parse(ics));
  return { cal, events: cal.getAllSubcomponents('vevent').map(v => new ICAL.Event(v)) };
};

test('a calendar parser reads the file: every event, with its UID, all-day dates, title and description', () => {
  const events = build();
  assert.ok(events.length >= 7);
  const { cal, events: read } = parse(C.buildIcs(events, { now: NOW }));
  assert.equal(cal.name, 'vcalendar');
  assert.equal(cal.getFirstPropertyValue('version'), '2.0');
  assert.equal(cal.getFirstPropertyValue('prodid'), '-//Altiora//Deadlines//EN');
  assert.equal(read.length, events.length);
  const dash = (/** @type {string} */ s) => `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  read.forEach((e, i) => {
    assert.equal(e.uid, events[i].uid);
    assert.equal(e.summary, events[i].summary);          // escaping and folding undone by the parser
    assert.equal(e.description, events[i].description);
    assert.equal(e.startDate.isDate, true);
    assert.equal(e.startDate.toString(), dash(events[i].date));
    assert.equal(e.endDate.toString(), dash(events[i].end));
    assert.ok(e.endDate.compare(e.startDate) > 0);
    const alarm = e.component.getFirstSubcomponent('valarm');
    assert.equal(String(alarm?.getFirstPropertyValue('trigger')), '-P7D');
  });
});

test('official and student-added dates are told apart in the file, and an official one carries its source', () => {
  const { events } = parse(C.buildIcs(build(), { now: NOW }));
  const own = events.filter(e => e.uid.startsWith('own-'));
  assert.deepEqual(own.map(e => e.summary), ['Reference request; Mr Khan, room 4\\B (added by you)']);
  assert.match(own[0].description, /^You added this date in Altiora\. Altiora has not checked it\./);
  for (const e of events.filter(x => !x.uid.startsWith('own-'))) {
    assert.match(e.description, /^Official date\. Last checked 2026-\d\d-\d\d\./);
    assert.match(e.description, /\nhttps:\/\/(?!usealtiora)/);
    assert.match(e.summary, /\(official date\)$/);
    assert.doesNotMatch(e.summary, /typical|added by you/);
  }
});

test('a multi-day range ends on the day after its last day', () => {
  const e = parse(C.buildIcs(build(), { now: NOW })).events.find(x => x.uid === 'cambridge-interviews-2026@usealtiora.com');
  assert.equal(e?.startDate.toString(), '2026-12-07');
  assert.equal(e?.endDate.toString(), '2026-12-19');
});

test('re-importing updates: same UIDs when a date, title or shortlist changes, and a higher SEQUENCE', () => {
  const uids = (/** @type {any[]} */ es) => es.map(e => e.uid);
  const first = build();
  assert.equal(new Set(uids(first)).size, first.length, 'UIDs are unique');
  const moved = build({
    student: [{ ...student[0], title: 'Renamed', date: '2027-01-31' }],
    official: { ...official, records: official.records.map((/** @type {any} */ r) => (r.id === 'lnat-london-sit-2026' ? { ...r, date: '2027-01-02' } : r)) },
  });
  assert.deepEqual(uids(moved).sort(), uids(first).sort());
  const fewer = build({ targets: [targets[0]] });
  for (const u of uids(fewer)) assert.ok(uids(first).includes(u), u);
  const seq = (/** @type {Date} */ now) => parse(C.buildIcs(first, { now })).events[0].sequence;
  assert.ok(seq(new Date('2026-11-15T11:05:00Z')) > seq(NOW));
  assert.ok(seq(new Date('2090-01-01T00:00:00Z')) < 2 ** 31);
});

test('ics: CRLF only, every line at most 75 octets, characters never split', () => {
  const ics = C.buildIcs(build(), { now: NOW });
  assert.ok(ics.endsWith('\r\n'));
  assert.ok(!/[^\r]\n/.test(ics), 'bare LF');
  for (const l of ics.split('\r\n')) assert.ok(Buffer.byteLength(l, 'utf8') <= 75, l);
  const folded = C.foldLine(`SUMMARY:${'é'.repeat(60)}`);
  for (const l of folded.split('\r\n')) assert.ok(Buffer.byteLength(l, 'utf8') <= 75);
  assert.equal(folded.replace(/\r\n /g, ''), `SUMMARY:${'é'.repeat(60)}`);
});

test('ics: text the student typed cannot add lines or properties', () => {
  assert.equal(C.escapeText('a, b; c\\d\ne\rf'), 'a\\, b\\; c\\\\d\\ne\\nf');
  const { events } = parse(C.buildIcs(build({ targets: [], student: [{ ...student[0], id: 'x\r\nEND:VEVENT', title: 'Hi\r\nEND:VEVENT\rATTACH:x' }] }), { now: NOW }));
  assert.equal(events.length, 1);
  assert.equal(events[0].component.hasProperty('attach'), false);
  assert.match(events[0].uid, /^own-[A-Za-z0-9_-]+@usealtiora\.com$/);
});

test('Google Calendar link: same title, all-day dates and description', () => {
  const e = build().find((/** @type {any} */ x) => x.uid === 'cambridge-interviews-2026@usealtiora.com');
  const u = new URL(C.googleCalendarUrl(e));
  assert.equal(`${u.origin}${u.pathname}`, 'https://calendar.google.com/calendar/render');
  assert.equal(u.searchParams.get('text'), 'Cambridge main interview period (official date)');
  assert.equal(u.searchParams.get('dates'), '20261207/20261219');
  assert.equal(u.searchParams.get('details'), e.description);
});

test('open method: Apple devices get the data: URL, others a dated download', () => {
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
  const macSafari = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
  const macChrome = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
  assert.equal(C.openMethod({ userAgent: iphone }), 'data-url');
  assert.equal(C.openMethod({ userAgent: macSafari, platform: 'MacIntel', maxTouchPoints: 0 }), 'data-url');
  assert.equal(C.openMethod({ userAgent: macSafari, platform: 'MacIntel', maxTouchPoints: 5 }), 'data-url'); // iPadOS
  assert.equal(C.openMethod({ userAgent: macChrome, platform: 'MacIntel', maxTouchPoints: 0 }), 'download');
  assert.ok(C.dataUrl('BEGIN:VCALENDAR\r\n').startsWith('data:text/calendar;charset=utf-8,BEGIN%3AVCALENDAR%0D%0A'));
  assert.equal(C.fileName('20261115'), 'altiora-calendar-2026-11-15.ics');
});
