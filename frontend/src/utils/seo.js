import { useEffect } from "react";
import { BRAND_NAME, SITE } from "../config/site";

const SITE_URL = SITE.site_url.replace(/\/$/, "");

function setMeta(selector, attr, value) {
  let el = document.head.querySelector(selector);
  if (!value) {
    el?.remove();
    return;
  }
  if (!el) {
    el = document.createElement(selector.startsWith("link") ? "link" : "meta");
    const [, key, name] = selector.match(/\[(\w+)="([^"]+)"\]/);
    el.setAttribute(key, name);
    document.head.appendChild(el);
  }
  el.setAttribute(attr, value);
}

/**
 * Keep <title>, description and canonical in step with client-side navigation.
 * The server already sends the right tags on first load (backend app/seo.py).
 */
export function useSeo({ title, description, path, noindex = false }) {
  useEffect(() => {
    if (!title) return;
    document.title = title.includes(BRAND_NAME) ? title : `${title} | ${BRAND_NAME}`;
    setMeta('meta[name="description"]', "content", description);
    setMeta('link[rel="canonical"]', "href", path ? SITE_URL + path : null);
    setMeta('meta[property="og:title"]', "content", document.title);
    setMeta('meta[property="og:url"]', "content", path ? SITE_URL + path : null);
    const robots = document.head.querySelector('meta[name="robots"]');
    if (noindex && !robots) setMeta('meta[name="robots"]', "content", "noindex");
  }, [title, description, path, noindex]);
}
