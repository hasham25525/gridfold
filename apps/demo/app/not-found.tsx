import Link from 'next/link';
import { PlainPage } from './site/shell';

export default function NotFound() {
  return (
    <PlainPage title="There is no page here">
      <p>The link you followed may be old, or the address may have a typing mistake in it.</p>
      <p>
        Go to the <Link href="/">documentation</Link> or the <Link href="/demo/">live demo</Link>, or press{' '}
        <kbd>/</kbd> to search.
      </p>
    </PlainPage>
  );
}
