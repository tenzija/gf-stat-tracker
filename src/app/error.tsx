"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="fallback-page">
      <span className="pixel-heart" aria-hidden="true" />
      <h1>A tiny pause in the magic.</h1>
      <p>We couldn’t load your little world. Please try again in a moment.</p>
      <button className="button primary" onClick={reset}>
        Try again
      </button>
    </main>
  );
}
