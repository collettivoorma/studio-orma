import { getCollection } from 'astro:content';
/** Media links in display order: by "order", then newest first. */
export async function getMedia() {
  return (await getCollection('media')).sort((a, b) =>
    (a.data.order ?? 999) - (b.data.order ?? 999) ||
    (b.data.date?.valueOf() ?? 0) - (a.data.date?.valueOf() ?? 0));
}
export const mediaMeta = (m: any) => [m.data.kind, m.data.author, m.data.date?.toLocaleDateString('it-IT', { timeZone: 'Europe/Rome', day: 'numeric', month: 'long', year: 'numeric' })].filter(Boolean).join(' · ');

/* Outlet logos, matched on the "Testata / sito" name, so every article from the same outlet
   gets its logo without setting it each time. A Logo set in the CMS entry wins. */
const LOGOS: Record<string, string> = {
  'artribune': '/images/media/artribune.svg',
  'exibart': '/images/media/exibart.png',
  'zero': '/images/media/zero.svg',
  'rome art week': '/images/media/rome-art-week.svg',
  'art a part of cult(ure)': '/images/media/art-a-part-of-culture.svg',
  'art frame': '/images/media/art-frame.png',
  'art sharing': '/images/media/art-sharing.png',
  'artesnews': '/images/media/artesnews.svg',
  'domus': '/images/media/domus.svg',
  'econique': '/images/media/econique.png',
  'inside art': '/images/media/inside-art.png',
  'quarta parete roma': '/images/media/quarta-parete.png',
  'revenews': '/images/media/revenews.png',
  'segnonline': '/images/media/segnonline.svg',
};
export const logoFor = (m: any): string | undefined => m.data.logo || LOGOS[m.data.source.trim().toLowerCase()];
