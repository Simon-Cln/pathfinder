import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center p-8">
      <div className="card empty-state max-w-md">
        <h1 className="heading-2">Page not found</h1>
        <p className="body">This page does not exist.</p>
        <Link href="/" className="button">
          Back to the dashboard
        </Link>
      </div>
    </main>
  );
}
