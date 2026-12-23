const API_BASE = "/api";

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = data.detail;
    const message = typeof detail === "string" ? detail : detail?.message;
    throw Object.assign(new Error(message || `Request failed (${res.status})`), { code: detail?.code });
  }
  return data;
}

export function sendReturnRequest(payload) {
  return request("/support/returns", { method: "POST", body: JSON.stringify(payload) });
}

export function sendContactMessage(payload) {
  return request("/support/contact", { method: "POST", body: JSON.stringify(payload) });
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

export function subscribeDropAlerts(email, language = "en", source = "footer") {
  return request("/subscribe", { method: "POST", body: JSON.stringify({ email, language, source }) });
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

export function fetchLocale() {
  return request("/locale");
}

// ---------- Shopper accounts (session is an HttpOnly cookie) ----------
export const accountApi = {
  config: () => request("/auth/config"),
  session: () => request("/auth/session"),
  googleLogin: (credential) =>
    request("/auth/google", { method: "POST", body: JSON.stringify({ credential }) }),
  devLogin: (email, name) =>
    request("/auth/dev-login", { method: "POST", body: JSON.stringify({ email, name }) }),
  logout: () => request("/auth/logout", { method: "POST" }),
  summary: () => request("/account/summary"),
  saveSaved: (productIds, mode = "replace") =>
    request("/account/saved", { method: "PUT", body: JSON.stringify({ product_ids: productIds, mode }) }),
  claimOrder: (sessionId) =>
    request("/account/claim-order", { method: "POST", body: JSON.stringify({ session_id: sessionId }) }),
};

// ---------- Admin ----------
async function adminRequest(path, token, options = {}) {
  const isForm = options.body instanceof FormData;
  const res = await fetch(`${API_BASE}/admin${path}`, {
    ...options,
    headers: {
      ...(isForm ? {} : { "Content-Type": "application/json" }),
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = Array.isArray(data.detail)
      ? data.detail.map((d) => `${d.loc?.slice(1).join(".")}: ${d.msg}`).join("; ")
      : data.detail;
    const err = new Error(detail || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

/** Signed in with Google as an admin (ADMIN_EMAILS)? Swap the shopper session for an admin token. */
export function adminGoogleSession() {
  return request("/admin/google-session", { method: "POST" });
}

export function adminConfig() {
  return request("/admin/config");
}

export function adminLogin(password) {
  return request("/admin/login", { method: "POST", body: JSON.stringify({ password }) });
}

export const adminApi = {
  me: (token) => adminRequest("/me", token),
  listProducts: (token) => adminRequest("/products", token),
  getProduct: (token, id) => adminRequest(`/products/${encodeURIComponent(id)}`, token),
  listOrders: (token) => adminRequest("/orders?limit=200", token),
  shipOrder: (token, id, payload) =>
    adminRequest(`/orders/${encodeURIComponent(id)}/ship`, token, { method: "POST", body: JSON.stringify(payload) }),
  listReturns: (token) => adminRequest("/returns", token),
  returnAction: (token, id, payload) =>
    adminRequest(`/returns/${encodeURIComponent(id)}/action`, token, { method: "POST", body: JSON.stringify(payload) }),
  resendReturnEmail: (token, id) =>
    adminRequest(`/returns/${encodeURIComponent(id)}/email`, token, { method: "POST" }),
  getReturnAddress: (token) => adminRequest("/return-address", token),
  saveReturnAddress: (token, text) =>
    adminRequest("/return-address", token, { method: "PUT", body: JSON.stringify({ text }) }),
  listSubscribers: (token) => adminRequest("/subscribers", token),
  createProduct: (token, payload) =>
    adminRequest("/products", token, { method: "POST", body: JSON.stringify(payload) }),
  updateProduct: (token, id, payload) =>
    adminRequest(`/products/${encodeURIComponent(id)}`, token, { method: "PUT", body: JSON.stringify(payload) }),
  deleteProduct: (token, id) =>
    adminRequest(`/products/${encodeURIComponent(id)}`, token, { method: "DELETE" }),
  uploadImage: (token, file) => {
    const form = new FormData();
    form.append("file", file);
    return adminRequest("/upload", token, { method: "POST", body: form });
  },
};
