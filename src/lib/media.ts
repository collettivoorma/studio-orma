import { getCollection } from 'astro:content';
/** Media links in display order: by "order", then newest first. */
export async function getMedia() {
  return (await getCollection('media')).sort((a, b) =>
    (a.data.order ?? 999) - (b.data.order ?? 999) ||
    (b.data.date?.valueOf() ?? 0) - (a.data.date?.valueOf() ?? 0));
}
export const mediaMeta = (m: any) => [m.data.kind, m.data.author, m.data.date?.toLocaleDateString('it-IT', { timeZone: 'Europe/Rome', day: 'numeric', month: 'long', year: 'numeric' })].filter(Boolean).join(' · ');
