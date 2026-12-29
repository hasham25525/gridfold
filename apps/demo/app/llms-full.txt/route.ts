import { llmsFull } from '../site/docs';

// The whole documentation as one Markdown file, with the code of every example in it.
export const dynamic = 'force-static';

export function GET() {
  return new Response(llmsFull(), { headers: { 'content-type': 'text/plain; charset=utf-8' } });
}
