import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center p-8">
      <div className="card empty-state max-w-md">
        <h1 className="heading-2">Page introuvable</h1>
        <p className="body">Cette page n’existe pas.</p>
        <Link href="/" className="button">
          Retour à l’accueil
        </Link>
      </div>
    </main>
  );
}
