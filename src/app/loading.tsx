export default function Loading() {
  return (
    <main className="fallback-page" aria-busy="true">
      <span className="pixel-heart loading-heart" aria-hidden="true" />
      <p className="eyebrow">A LITTLE MAGIC IS LOADING...</p>
    </main>
  );
}
