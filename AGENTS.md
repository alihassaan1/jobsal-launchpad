# Project architecture
- Infer admin Tabs and Seg option types from their selected value instead of JSX type arguments, because preview instrumentation cannot parse generic JSX tags.
- Keep one persistent invoice per private package, with invoice payment status synchronized transactionally from the package to prevent duplicate invoices and payment drift.
- Scope admin language with a fixed English context without changing the saved public-language preference.
- Create companies for private packages through server-validated admin actions linked to existing employer accounts, never to the current admin by default.

- Keep public PayPal prices and allowances in the server product catalog; public pricing, account upgrades and admin Packages import it rather than the legacy subscription-plan prices so charged and displayed amounts cannot diverge.
- Client quotations store immutable private company-and-employer-bound price, credits, name and dates, separate from recurring subscriptions; server-validated admins assign them, checkout derives amounts from stored offers, and service-only transactional functions settle all payments and consume credits to prevent partial fulfillment and quota races.
- Map PayPal package identities to supported subscription-tier enums and pending approval to trial status; preserve package identity in plan_slug so payment activation cannot fail on unsupported enum values.
- Derive client publication expiry from stored publication timestamps in the public jobs view rather than polling to hide expired vacancies.
- File storage lives in Cloudflare R2 (S3-compatible via aws4fetch): resumes under `resumes/` and user documents under `documents/{certificates,cover-letters,experience-letters,thumbnails}/{userId}/` (private; owner/admin presigned GET, employers via document-access), legacy Supabase-bucket paths still resolved by prefix, website images under `images/{blog,logos,banners,ads,jobs,templates,misc}/` (public via R2_PUBLIC_URL, folder allowlisted server-side); the `r2-storage` edge function issues presigned URLs and content generators fall back to the Supabase `blog-images` bucket when R2 is unconfigured.
- Invoices are never deleted (database trigger blocks it); voiding keeps the number. Seller block and the reverse-charge rule live in src/lib/invoiceRules.ts and are mirrored in generate-invoice-pdf.
- Company deletion must complete all blocking reads successfully before any mutation, so rejected attempts preserve billing and package records.

- Admin endpoints use shared server-side role validation; scheduled and email endpoints accept a configured internal credential, service-role bearer, or task-scoped single-use database token so external cron never stores a reusable secret.
- Page-view counters use browser-session suppression plus service-role, keyed visitor/page/time-window receipts; advertising purchases stay pending until an exact-amount PayPal capture is verified and settled transactionally.
