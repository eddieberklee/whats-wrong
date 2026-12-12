// Saved research is scoped to a domain or an exact product page.
export function savedKey(input) {
  const url = new URL(input);
  if (
    !["https:", "http:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.port
  )
    throw Error("Use a public company or product URL.");
  return url.hostname.replace(/^www\./, "") + url.pathname.replace(/\/+$/, "");
}
