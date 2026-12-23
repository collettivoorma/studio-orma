import type { CollectionEntry } from 'astro:content';

type Event = CollectionEntry<'events'>;

const rome = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit'
});
/** Civil day in Rome, as YYYY-MM-DD (the host builds in UTC). */
export const romeDay = (date: Date) => rome.format(date);

/** The days that matter for an event: run, opening and closing. */
export function eventDays({ data }: Event) {
  const start = romeDay(data.start);
  const end = data.end ? romeDay(data.end) : start;
  // Some past receptions were published as events of their own.
  const vernissage = data.vernissage ? romeDay(data.vernissage)
    : data.opening?.trim() || /^vernissage\b/i.test(data.title) ? start : null;
  const finissage = data.finissage ? romeDay(data.finissage)
    : /^finissage\b/i.test(data.title) ? start : null;
  return { start, end, vernissage, finissage };
}

/* ---- .ics file (Apple Calendar, Google Calendar, Outlook) ---- */

const STUDIO = 'Studio Orma, Via Francesco Amici 10, 00152 Roma';

const addDays = (day: string, n: number) =>
  new Date(Date.parse(day + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const compact = (iso: string) => iso.replace(/[-:]/g, '').replace(/\.\d+/, '');

/** "10:00–17:30", "16.00 - 20.00", "dalle 18:00" -> ["10:00", "17:30"] */
function times(text?: string) {
  return [...(text ?? '').matchAll(/\b([01]?\d|2[0-3])[:.]([0-5]\d)\b/g)]
    .slice(0, 2).map(m => `${m[1].padStart(2, '0')}:${m[2]}`);
}

/** Wall-clock time in Rome -> UTC stamp, so no time zone table is needed in the file. */
function utcStamp(day: string, time: string) {
  const wall = Date.parse(`${day}T${time}:00Z`);
  const hour = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Rome', dateStyle: 'short', timeStyle: 'medium'
  }).format(new Date(wall - 36e5));                       // Rome is UTC+1 or UTC+2
  const offset = Date.parse(hour.replace(' ', 'T') + 'Z') - (wall - 36e5);
  return compact(new Date(wall - offset).toISOString());
}

const escape = (text: string) =>
  text.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');

/** Lines longer than 75 bytes must continue on the next one, after a space. */
function fold(line: string) {
  const out: string[] = [];
  let current = '';
  for (const char of line) {
    if (Buffer.byteLength(current + char) > 74) { out.push(current); current = ''; }
    current += char;
  }
  return [...out, current].join('\r\n ');
}

export function icsFor(event: Event, site: URL) {
  const { id, data } = event;
  const { start, end, vernissage, finissage } = eventDays(event);
  const url = new URL(`/events/${id}/`, site).href;
  const long = (day: string) => new Date(day + 'T12:00:00Z')
    .toLocaleDateString('it-IT', { timeZone: 'Europe/Rome', weekday: 'long', day: 'numeric', month: 'long' });
  const summary = [data.title, data.artist].filter(Boolean).join(' — ');
  const place = /^studio orma$/i.test(data.location.trim()) ? STUDIO
    : data.location.toLowerCase().includes(data.city.toLowerCase()) ? data.location
    : `${data.location}, ${data.city}`;
  const details = [
    data.excerpt?.trim(),
    data.time && `Orario: ${data.time}`,
    data.opening ? `Opening: ${data.opening}` : vernissage && end !== start && `Vernissage: ${long(vernissage)}`,
    data.hours && `Orari di apertura: ${data.hours}`,
    finissage && end !== start && `Finissage: ${long(finissage)}${data.finissageTime ? `, ${data.finissageTime}` : ''}`,
    url,
  ].filter(Boolean).join('\n');

  const [from, to] = start === end ? times(data.time) : [];
  const when = from ? [
    `DTSTART:${utcStamp(start, from)}`,
    // an event ending after midnight ends on the next day
    ...(to ? [`DTEND:${utcStamp(to > from ? start : addDays(start, 1), to)}`] : []),
  ] : [
    `DTSTART;VALUE=DATE:${compact(start)}`,
    `DTEND;VALUE=DATE:${compact(addDays(end, 1))}`,        // the end day is exclusive
    'TRANSP:TRANSPARENT',                                  // a long show must not mark every day as busy
  ];
  const alarm = (trigger: string, text: string) =>
    ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escape(text)}`, `TRIGGER${trigger}`, 'END:VALARM'];

  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Studio Orma//Eventi//IT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${id}@studioorma.it`,
    `DTSTAMP:${compact(new Date().toISOString())}`,
    ...when,
    `SUMMARY:${escape(summary)}`,
    `LOCATION:${escape(place)}`,
    `DESCRIPTION:${escape(details)}`,
    `URL:${url}`,
    // the day before: 24 hours ahead with a time, at 18:00 for whole-day entries
    ...alarm(from ? ':-P1D' : ':-PT6H', `Domani: ${summary}`),
    // shows also remind at 18:00 on the eve of the last day
    ...(end !== start ? alarm(';RELATED=END:-PT30H', `Domani ultimo giorno: ${summary}`) : []),
    'END:VEVENT', 'END:VCALENDAR',
  ].map(fold).join('\r\n') + '\r\n';
}
