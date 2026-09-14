import Link from "next/link";
export default function NotFound() {
  return (
    <main className="fallback-page">
      <span className="pixel-heart" aria-hidden="true" />
      <p className="eyebrow">404 · A LITTLE LOST</p>
      <h1>Your happy place is this way.</h1>
      <Link href="/" className="button primary">
        Back to Love Arcade
      </Link>
    </main>
  );
}
