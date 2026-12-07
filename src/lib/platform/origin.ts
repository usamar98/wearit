import { applicationOrigin } from "../seo/environment";

/** Validate the HTTP Host that the browser addressed when Next normalizes a local URL. */
export function sameOrigin(request: Request) {
  const source = request.headers.get("origin");
  if (!source) return false;
  try {
    const origin = new URL(source),
      target = new URL(request.url);
    if (
      origin.origin !== source ||
      !["http:", "https:"].includes(origin.protocol)
    )
      return false;
    const host = request.headers.get("host") || target.host;
    return (
      source === applicationOrigin() ||
      (origin.protocol === target.protocol && origin.host === host)
    );
  } catch {
    return false;
  }
}
