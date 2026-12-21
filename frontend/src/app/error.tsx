'use client';

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="flex min-h-screen items-center justify-center p-8">
      <div className="card empty-state max-w-md">
        <h1 className="heading-2">Something went wrong</h1>
        <p className="body">An unexpected error occurred while displaying this page.</p>
        <button type="button" className="button" onClick={reset}>
          Try again
        </button>
      </div>
    </main>
  );
}
