import type { Metadata } from 'next';
import { Demo } from './demo';
import './demo.css';

export const metadata: Metadata = {
  title: 'Live demo',
  description: 'The grid with 100,000 rows of made-up people: sort, filter, group, edit and select them in your browser.',
};

export default function DemoPage() {
  return <Demo />;
}
