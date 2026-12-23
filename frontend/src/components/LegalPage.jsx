// Privacy policy and terms of service. English only: legal text is kept in one language
// so there is a single authoritative version. Linked from the footer and from the
// Google sign-in consent screen (Google requires a public privacy policy).

import { CONTACT_EMAIL as CONTACT, OPERATOR_LINE } from "../config/site";

const UPDATED = "December 22, 2026";

function Privacy() {
  return (
    <>
      <h1 className="account-title">Privacy Policy</h1>
      <p className="account-muted">Last updated {UPDATED}</p>

      <h2 className="account-h2">What we collect</h2>
      <ul>
        <li>
          <strong>When you sign in with Google:</strong> your name, email address and profile picture, and
          Google's account ID. We never see your Google password, and we ask for no other Google data.
        </li>
        <li>
          <strong>When you order:</strong> the items, prices, promo code and gift note, plus the email and
          shipping address you give at checkout. Payments are processed by Stripe; we never receive or store
          your card number.
        </li>
        <li>
          <strong>When you contact us or ask for a return:</strong> your name, email address, order number and
          what you write in the form.
        </li>
        <li>
          <strong>Saved keepsakes:</strong> the products you heart, so they appear on all your devices.
        </li>
        <li>
          <strong>Location estimate:</strong> your country, guessed from your IP address, to show prices in
          your currency and language. It is not stored with your account.
        </li>
      </ul>

      <h2 className="account-h2">How we use it</h2>
      <p>
        To process and ship your orders, show your purchase history, keep you signed in, sync your saved items,
        and suggest souvenirs based on what you have bought. We do not sell your data and do not use it for
        third-party advertising.
      </p>

      <h2 className="account-h2">Who we share it with</h2>
      <p>
        Only the services that run the shop: Stripe (payments), Google Cloud (hosting and database), Resend
        (order and support emails), and the carrier that delivers your parcel. Each handles your data under its own privacy terms.
      </p>

      <h2 className="account-h2">Cookies</h2>
      <p>
        One essential cookie keeps you signed in (for 30 days or until you sign out). Your bag, language and
        saved items are also kept in your browser's local storage. We use no tracking or advertising cookies.
      </p>

      <h2 className="account-h2">Your choices</h2>
      <p>
        You can sign out at any time from <a href="/account">My Passport</a>. To get a copy of your data or
        have your account and order history deleted, email us at <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.
        Order records needed for tax and accounting may be kept as the law requires.
      </p>
    </>
  );
}

function Terms() {
  return (
    <>
      <h1 className="account-title">Terms of Service</h1>
      <p className="account-muted">Last updated {UPDATED}</p>

      <h2 className="account-h2">Orders and prices</h2>
      <p>
        Prices are set in US dollars; amounts shown in other currencies marked "≈" are estimates and the final
        amount is shown at checkout. An order is confirmed once payment succeeds. We may cancel and refund an
        order if an item turns out to be unavailable.
      </p>

      <h2 className="account-h2">Promo codes</h2>
      <p>One promo code per order. Codes have no cash value and may change or end at any time.</p>

      <h2 className="account-h2">Shipping and returns</h2>
      <p>
        We pack orders in Toronto, Canada, in 3–7 business days. They then spend 10–20 days in transit. These
        times are estimates. We ship to the countries listed on our <a href="/pages/shipping">shipping page</a>.
        In the United States we ship to the 48 contiguous states and Washington, D.C. only. We don't ship to
        overseas territories or remote islands. We pay duties and import taxes on orders to the United
        States. For other countries they are not included and may be payable by the recipient.
      </p>
      <p>
        You can return unused items, with their original packaging complete, within 14 days of delivery for any
        reason. You pay the return postage and we don't refund the original shipping fee. Opened blind boxes can't be returned unless there is a quality
        problem. If something arrives damaged, faulty or isn't what you ordered, email us: we'll replace or
        refund it, including the original shipping fee, and cover the postage. See <a href="/pages/returns">Returns</a> for how it works. None of this
        limits your rights under the law where you live.
      </p>

      <h2 className="account-h2">Your account</h2>
      <p>
        You sign in with your Google account and are responsible for activity on it. See our{" "}
        <a href="/privacy">Privacy Policy</a> for how we handle your data.
      </p>

      <h2 className="account-h2">Contact</h2>
      <p>
        Questions? Email <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.
      </p>
      <p>{OPERATOR_LINE}.</p>
    </>
  );
}

export default function LegalPage({ kind }) {
  return (
    <div className="container account-page">
      <article className="account-card legal-page">{kind === "terms" ? <Terms /> : <Privacy />}</article>
    </div>
  );
}
