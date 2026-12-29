import type { Metadata } from 'next';
import { HOME_SLUG, SLUGS } from '../../site/nav';
import { DocPage, docMetadata } from '../../site/shell';

interface Props {
  params: Promise<{ slug: string }>;
}

// Every page is known when the site is built, and nothing else is one.
export const dynamicParams = false;

export function generateStaticParams() {
  return SLUGS.filter((slug) => slug !== HOME_SLUG).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return docMetadata((await params).slug);
}

export default async function Page({ params }: Props) {
  return <DocPage slug={(await params).slug} />;
}
