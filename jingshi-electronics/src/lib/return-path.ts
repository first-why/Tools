import { isInternalRole } from "./roles";

export function returnPath(value: unknown, role: string) {
  const internal = isInternalRole(role);
  const fallback = internal ? "/admin" : "/";
  if (
    typeof value !== "string" ||
    !value.startsWith("/") ||
    /[\\\r\n\t]/.test(value)
  )
    return fallback;
  try {
    const url = new URL(value, "https://local.invalid");
    if (url.origin !== "https://local.invalid" || url.pathname.startsWith("//"))
      return fallback;
    const allowed = [
      "/",
      "/products",
      "/contact",
      "/partners",
      "/about",
    ].includes(url.pathname);
    if (
      allowed ||
      (internal && /^\/admin(?:\/[a-z0-9-]+)*$/.test(url.pathname))
    )
      return url.pathname + url.search;
  } catch {
    /* skip invalid return URLs */
  }
  return fallback;
}
