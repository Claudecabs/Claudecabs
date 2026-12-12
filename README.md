# Claude Cabs online taxi platform

This project upgrades the uploaded Claude Cabs site into a small deployable booking platform.

## Included
- Responsive public website, retaining the uploaded design and embedded gallery photos.
- Online booking endpoint that stores booking requests in `data/bookings.json` and returns a reference number.
- WhatsApp booking using the same trip details.
- Cash, MTN MoMo and Airtel Money preference captured with each booking.
- Private admin page at `/admin.html` to review requests and update booking/payment statuses.
- No customer payment is taken automatically. Mobile Money instructions must be verified and sent manually until a payment provider account and API integration are configured.

## Run locally
1. Install Node.js 18 or newer.
2. Copy `.env.example` to `.env` and set a long random `ADMIN_TOKEN`.
3. The server reads `.env` automatically in local development; configure the same variables in your hosting dashboard in production.
4. Run `npm start`.
5. Open `http://localhost:3000` and `/admin.html`.

The server uses Node.js built-ins only. `DATA_DIR` must be on persistent storage in production or bookings can be lost when a host restarts/redeploys the app.

## Launch checklist
1. Register/confirm the business name and legal status before publishing any company suffix or licence claims. This version uses “Claude Cabs” and does not claim to be a registered Ltd company.
2. Confirm the WhatsApp booking number `+250 783 110 076`, email address and social handles are still correct.
3. Check every service, price, vehicle/capacity claim, service area, and availability statement. The displayed prices are starting prices, not an automatic fare quote.
4. Configure persistent disk/storage for the `data` folder. Back up bookings regularly and restrict admin access.
5. Set `ADMIN_TOKEN` to a unique secret of at least 32 random characters. Never commit `.env` or share the token.
6. Deploy the Node app to a host that supports a persistent volume and custom domain. Point `claudecabs.rw` DNS to the host and enable HTTPS. Set `SITE_ORIGIN=https://claudecabs.rw`.
7. Test online booking, WhatsApp booking, mobile layout, date/time handling, admin login, status updates, backups and restoration before announcing the site.
8. Add a privacy notice and terms/cancellation policy before collecting live customer data.

## Mobile Money status
The site records the customer's selected payment method. It does **not** yet initiate or verify MTN MoMo or Airtel Money payments. To accept automated payments, Claude Cabs must first obtain the appropriate merchant/payment-provider onboarding and API credentials, then connect a server-side integration. Do not put API secrets in browser code.

## Important production notes
- The included JSON-file store is a lightweight launch prototype, not a high-volume multi-user database. For scale, move to managed PostgreSQL and add backups, monitoring, and audit logs.
- The included admin key is a simple shared-secret gate. For a larger team, replace it with proper user accounts and role-based access.
- Customer details are personal data. Publish a privacy notice, limit access, define retention, and secure backups.
