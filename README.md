# Nuxt Minimal Starter

Look at the [Nuxt documentation](https://nuxt.com/docs/getting-started/introduction) to learn more.

## Setup

Make sure to install dependencies:

```bash
# npm
npm install

# pnpm
pnpm install

# yarn
yarn install

# bun
bun install
```

## Development Server

Start the development server on `http://localhost:3000`:

```bash
# npm
npm run dev

# pnpm
pnpm dev

# yarn
yarn dev

# bun
bun run dev
```

## Production

Build the application for production:

```bash
# npm
npm run build

# pnpm
pnpm build

# yarn
yarn build

# bun
bun run build
```

Locally preview production build:

```bash
# npm
npm run preview

# pnpm
pnpm preview

# yarn
yarn preview

# bun
bun run preview
```


## Pharmacy Cloud Till

Staff use `/<pharmacy>/services/till` from the company menu. The company staff bearer token and domain headers authenticate `/api/pharmacy-till`; no company API key belongs in the browser. Recruiter and unrecognized identities cannot open Till.

Staff sign in at `/<pharmacy>/services/login`. The power-outage workflow still requires an internet connection to MedsGH (for example mobile data); it is not an offline browser checkout engine.

The mobile card-based sale supports fractional quantities, synced unit conversion and base-unit batch allocation, configured split payment options (including the customer’s pharmacy-local wallet when its synced balance is available), customer credit and insurance with per-item dosage/frequency/duration. Estimates use integer pesewas; the server validates stock, permissions, pricing, policy/credit/wallet eligibility and inclusive tax before returning the authoritative receipt. No receipt means no confirmed sale. History shows cloud receipts and local import status separately. Unit conversions requiring finer than six-decimal base quantities are explicitly rejected rather than rounded.

Regular cash checkout separates the cash received from applied payment allocations and shows change. Customer percentage discounts and synced batch promotions apply automatically; manager-only line/order discount and price overrides do not grant cashiers additional authority. Gross line amounts and discount amounts round separately half-up to pesewas. Receipt subtotal is gross and its discount includes line, customer, order and promotion deductions. Inclusive tax is allocated across net taxable/non-taxable lines after these deductions, rather than added again.

Drafts are scoped by pharmacy domain, company and staff ID, recover across refresh, and expire after 24 hours unless a checkout is unresolved. Sign-out clears editable drafts but retains a scoped immutable unresolved request journal, so the same staff member can reconcile it after signing in again. A network error never creates a replacement UUID: status lookup precedes retransmission of the exact saved payload. Local storage failure disables checkout; clearing browser data while an outcome is unknown is unsafe. A pending cloud sale is already paid/committed only when its matching server receipt is returned, regardless of local import status.

On phones, Products and Cart are separate panes with a persistent cart total and checkout/status action; desktop shows both panes. Opening a receipt moves focus and scroll to its heading instead of leaving the user at the previous long cart’s scroll position.

Focused checks: `npm test -- tests/companyAccess.test.ts tests/till.test.ts tests/components/till.test.ts`.

Manual smoke: use an isolated pharmacy to check Products/Cart switching at 320px and 390px, desktop side-by-side panes, fractional unit conversion, automatic customer discounts, applied cash versus received cash, receipt focus/change, and sale-history import status. Confirm that no page requires horizontal scrolling.
Check out the [deployment documentation](https://nuxt.com/docs/getting-started/deployment) for more information.
