import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const titleFont = z.enum(['default','oswald','cormorant','ebgaramond','space','archivo']).optional().default('default');

const view = z.object({
  image: z.string(),
  alt: z.string(),
  caption: z.string(),
  credit: z.string().optional(),
});

const events = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/events' }),
  schema: z.object({
    title: z.string(),
    artist: z.string().optional(),
    start: z.coerce.date(),
    end: z.coerce.date().optional(),
    location: z.string(),
    city: z.string().default('Roma'),
    cover: z.string().optional(),
    // optional image used only on the homepage (slider and cards) instead of cover
    homeCover: z.string().optional(),
    homePoster: z.string().optional(), // paired with the photo in the slideshow
    // which part of the picture stays in frame in the homepage slideshow
    homeFocus: z.enum(['center','top','bottom']).optional().default('center'),
    featured: z.boolean().default(false),
    pinned: z.boolean().default(false),                          // first slide on the homepage
    excerpt: z.string().optional(),
    titleFont,
    gallery: z.array(z.string()).default([]),
    // A captioned gallery replaces the standalone cover and basic gallery on the event page.
    views: z.array(view).default([]),
    video: z.object({
      file: z.string(),
      title: z.string().optional(),
      poster: z.string().optional(),
      notice: z.string().optional(),
      captions: z.string().optional(),
      credit: z.string().optional(),
    }).nullish(),
    performance: z.object({
      artist: z.string(),
      date: z.coerce.date(),
      occasion: z.string().optional(),
      text: z.string().optional(),
      links: z.array(z.object({title: z.string(), url: z.string().url()})).default([]),
      views: z.array(view).default([]),
    }).nullish(),
    curators: z.string().optional(),
    textTitle: z.string().optional(),
    textAuthor: z.string().optional(),
    documents: z.array(z.object({title: z.string(), file: z.string()})).default([]),
    // optional practical info + tickets
    time: z.string().optional(),
    opening: z.string().optional(),                              // highlighted opening, e.g. "4/12 · dalle 18:00"
    vernissage: z.coerce.date().optional(), // optional calendar date for the opening
    finissage: z.coerce.date().optional(),                       // closing event; the homepage slideshow shows this date
    finissageTime: z.string().optional(),                        // e.g. "17:00–20:00"
    hours: z.string().optional(),                                // opening hours, e.g. "Gio, Ven, Sab · 17:00 — 20:00"                                 // e.g. "15:00 — 18:00"
    price: z.union([z.string(), z.number()]).optional(),          // e.g. "35 €" or 35
    ticketUrl: z.string().optional(),                             // checkout link (PayPal / Stripe payment link)
    soldOut: z.boolean().default(false),                          // sold out: button shows "Posti terminati" and is disabled
  }),
});

const articles = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/articles' }),
  schema: z.object({
    title: z.string(),
    author: z.string().optional(),
    date: z.coerce.date(),
    cover: z.string().optional(),
    coverCaption: z.string().optional(),                         // credit/caption under the cover image
    excerpt: z.string().optional(),
  }),
});

// external coverage: articles and listings about Studio Orma on other sites
const media = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/media' }),
  schema: z.object({
    title: z.string(),
    source: z.string(),                                          // e.g. Artribune
    logo: z.string().optional(),                                 // logo image shown instead of the name
    url: z.string().url(),
    kind: z.string().optional(),                                 // e.g. Articolo, Scheda dello spazio
    author: z.string().optional(),
    date: z.coerce.date().optional(),
    events: z.array(z.string()).default([]),
    order: z.number().optional(),                                // lower numbers first
  }),
});

export const collections = { events, articles, media };
