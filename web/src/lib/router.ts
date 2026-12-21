import { useEffect, useState } from "react";

/**
 * Hash routing, so the static build works on GitHub Pages with no server rewrites.
 *   #/            the landing page
 *   #/app/...     the app (plans, pay/:id, merchant, me)
 * Older links without the /app prefix (e.g. #/pay/7) are redirected, so shared
 * checkout links keep working.
 */
function read(): string[] {
  const parts = window.location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  if (parts[0] === "app") return parts.slice(1).length ? parts.slice(1) : ["home"];
  if (parts.length) {
    window.history.replaceState(null, "", `#/app/${parts.join("/")}`);
    return parts;
  }
  return [];
}

/** The current route, without the /app prefix. Empty means the landing page. */
export function useRoute(): string[] {
  const [parts, setParts] = useState(read);
  useEffect(() => {
    const on = () => {
      setParts(read());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return parts;
}

/** Link to an app screen ("plans", "pay/7"), or to the landing page with "". */
export const href = (path: string) => {
  const p = path.replace(/^\//, "");
  return p ? `#/app/${p}` : "#/";
};

export const go = (path: string) => {
  window.location.hash = href(path).slice(1);
};

/** Scroll to a section of the landing page without touching the route. */
export const scrollToId = (id: string) => (e: { preventDefault: () => void }) => {
  e.preventDefault();
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
};
