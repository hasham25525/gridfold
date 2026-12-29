import { searchIndex } from '../site/docs';

// Written once, when the site is built: the search box fetches it the first time it is opened.
export const dynamic = 'force-static';

export function GET() {
  return Response.json(searchIndex());
}
