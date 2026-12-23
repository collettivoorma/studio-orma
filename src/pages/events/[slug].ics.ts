import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { icsFor } from '../../lib/calendar';

// One calendar file per event, e.g. /events/hiss.ics
export async function getStaticPaths() {
  return (await getCollection('events')).map(event => ({ params: { slug: event.id }, props: { event } }));
}

export const GET: APIRoute = ({ props, site }) => new Response(icsFor(props.event, site!), {
  headers: { 'Content-Type': 'text/calendar; charset=utf-8' },
});
