import { useCallback, useEffect, useState } from "react";
import { Outlet, ScrollRestoration, useLocation, useNavigate, useOutletContext } from "react-router";
import SupportChat from "./components/SupportChat";
import CartDrawer from "./components/CartDrawer";
import Footer from "./components/Footer";
import Navbar from "./components/Navbar";
import MobileTabBar from "./components/MobileTabBar";
import AccountPage from "./components/AccountPage";
import LegalPage from "./components/LegalPage";
import HomePage from "./pages/HomePage";
import ProductPage from "./pages/ProductPage";
import CollectionPage from "./pages/CollectionPage";
import NotFoundPage from "./pages/NotFoundPage";
import { AuthProvider } from "./context/AuthContext";
import { CartProvider, useCart } from "./context/CartContext";
import { CatalogProvider, useCatalog } from "./context/CatalogContext";
import { LocaleProvider } from "./context/LocaleContext";

/**
 * Send same-site <a href> clicks through the router (no full page reload), so
 * plain links stay crawlable and still feel instant. /admin, downloads, new tabs,
 * modified clicks and in-page #hash links are left to the browser.
 */
function useRouterLinks() {
  const navigate = useNavigate();
  useEffect(() => {
    const onClick = (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target.closest?.("a[href]");
      if (!a || a.target || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname.startsWith("/admin") || url.pathname.startsWith("/api")) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search && url.hash) return;
      e.preventDefault();
      navigate(url.pathname + url.search + url.hash);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [navigate]);
}

function Layout() {
  const { toast } = useCart();
  const { checkoutMode } = useCatalog();
  const location = useLocation();
  const [savedOnly, setSavedOnly] = useState(false);
  const toggleSaved = useCallback(() => setSavedOnly((v) => !v), []);
  useRouterLinks();

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", "cuddle");
  }, []);

  const page = location.pathname === "/" ? "shop" : location.pathname.replace(/^\//, "").split("/")[0];

  return (
    <>
      <Navbar savedOnly={savedOnly} onToggleSavedOnly={toggleSaved} />
      <Outlet context={{ savedOnly, onToggleSavedOnly: toggleSaved }} />
      <Footer />
      <SupportChat />
      <CartDrawer checkoutMode={checkoutMode} />
      <MobileTabBar page={page} savedOnly={savedOnly} onToggleSavedOnly={toggleSaved} />
      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
      <ScrollRestoration />
    </>
  );
}

function Root() {
  return (
    <LocaleProvider>
      <AuthProvider>
        <CartProvider>
          <CatalogProvider>
            <Layout />
          </CatalogProvider>
        </CartProvider>
      </AuthProvider>
    </LocaleProvider>
  );
}

function withSaved(Component) {
  return function Wrapped() {
    const ctx = useOutletContextSafe();
    return <Component {...ctx} />;
  };
}

// Small indirection so pages receive savedOnly / onToggleSavedOnly as props.
function useOutletContextSafe() {
  return useOutletContext() || {};
}

export const routes = [
  {
    path: "/",
    element: <Root />,
    children: [
      { index: true, Component: withSaved(HomePage) },
      { path: "products/:slug", Component: ProductPage },
      { path: "collections/:slug", Component: withSaved(CollectionPage) },
      { path: "pages/:slug", lazy: async () => ({ Component: (await import("./pages/ContentPage")).default }) },
      { path: "account", Component: AccountPage },
      { path: "privacy", element: <LegalPage kind="privacy" /> },
      { path: "terms", element: <LegalPage kind="terms" /> },
      { path: "*", Component: NotFoundPage },
    ],
  },
];
