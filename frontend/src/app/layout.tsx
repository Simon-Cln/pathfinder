import '@fontsource-variable/instrument-sans';
import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'PathFinder – Find where you fit',
  description: 'Drop your CV, see the internships that fit you and exactly why.',
};

// Applied before first paint, so a saved or system dark theme never flashes light.
const themeScript = `try{var t=localStorage.getItem('pathfinder:theme');if(!t){t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
