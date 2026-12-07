import "./brands.css";
export default function BrandsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div className="brand-site">{children}</div>;
}
