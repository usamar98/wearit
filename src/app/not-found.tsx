import Link from "next/link";
export default function NotFound() {
  return (
    <div className="page-shell">
      <h1>Page unavailable</h1>
      <Link className="button" href="/">Return to WearBrief</Link>
    </div>
  );
}
