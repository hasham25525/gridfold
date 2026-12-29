import type { Metadata } from 'next';
import { HOME_SLUG } from './site/nav';
import { DocPage, docMetadata } from './site/shell';

export const metadata: Metadata = docMetadata(HOME_SLUG);

export default function Home() {
  return <DocPage slug={HOME_SLUG} />;
}
