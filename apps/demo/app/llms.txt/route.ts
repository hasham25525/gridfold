import { llmsIndex } from '../site/docs';

// A plain list of the pages, for programs that read documentation.
export const dynamic = 'force-static';

export function GET() {
  return new Response(llmsIndex(), { headers: { 'content-type': 'text/plain; charset=utf-8' } });
}
