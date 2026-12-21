import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'PathFinder – Find your internship',
  description: 'Upload your CV, get ranked internship offers and a tailored cover letter template.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
