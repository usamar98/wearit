import Link from "next/link";
export default function NotFound() {
  return (
    <div className="page-shell">
      <span className="eyebrow">Page unavailable</span>
      <h1>We couldn’t find this look.</h1>
      <Link className="button" href="/discover">
        Explore Discover
      </Link>
    </div>
  );
}
