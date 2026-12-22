'use client';

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="flex min-h-screen items-center justify-center p-8">
      <div className="card empty-state max-w-md">
        <h1 className="heading-2">Une erreur est survenue</h1>
        <p className="body">Une erreur inattendue s’est produite à l’affichage de cette page.</p>
        <button type="button" className="button" onClick={reset}>
          Réessayer
        </button>
      </div>
    </main>
  );
}
