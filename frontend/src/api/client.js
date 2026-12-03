const API_BASE = "/api";

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || `Request failed (${res.status})`);
  }
  return data;
}

export function fetchProducts({ category, mood, land, q, sort } = {}) {
  const params = new URLSearchParams();
  if (category && category !== "All") params.set("category", category);
  if (mood && mood !== "All") params.set("mood", mood);
  if (land && land !== "All") params.set("land", land);
  if (q && q.trim()) params.set("q", q.trim());
  if (sort && sort !== "featured") params.set("sort", sort);
  const qs = params.toString();
  return request(`/products${qs ? `?${qs}` : ""}`);
}

export function fetchCategories() {
  return request("/categories");
}

export function fetchMoods() {
  return request("/moods");
}

export function fetchCheckoutConfig() {
  return request("/checkout/config");
}

export function validatePromoCode(code, subtotalCents, distinctLandCount = 0) {
  return request("/checkout/promo", {
    method: "POST",
    body: JSON.stringify({
      code,
      subtotal_cents: subtotalCents,
      distinct_land_count: distinctLandCount,
    }),
  });
}

export function createCheckoutSession(payload) {
  return request("/checkout/session", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchCheckoutSession(sessionId) {
  return request(`/checkout/session/${encodeURIComponent(sessionId)}`);
}
