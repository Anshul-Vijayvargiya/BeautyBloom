# BeautyBloom Deployment Guide

## Backend environment

Create a local `.env` file using `.env.example` as a template. Do not commit `.env`.

- `MONGODB_URI`: MongoDB Atlas connection string.
- `PORT`: API port (defaults to 3000).
- `CORS_ORIGIN`: comma-separated exact frontend origins.
- `SLOT_CAPACITY`: maximum bookings per available time label (defaults to 3).

Create a MongoDB Atlas database user and restrict network access to the backend host's IP addresses. Keep credentials private.

Install and start the API:

```bash
npm install
npm run dev
```

The API starts after MongoDB connects. Check `GET /api/health`.

## Frontend

The frontend remains static HTML/CSS/JavaScript. Set the deployed API origin in `js/config.js`:

```js
window.BEAUTYBLOOM_API_URL = 'https://your-api-service.example';
```

Set `CORS_ORIGIN` to the exact deployed frontend origin(s).

## API routes

- `GET /api/health`: API and database status.
- `GET /api/availability?date=YYYY-MM-DD`: live slot capacity.
- `POST /api/bookings`: validate and save an appointment.

## Current scope and production checklist

- The default capacity is 3 bookings per time label. Configure `SLOT_CAPACITY` to match the salon. Staff-specific and service-duration-aware scheduling still needs a follow-up design.
- Booking and slot counters persist in MongoDB. Slot capacity uses atomic counter updates; MongoDB transactions are not required by this implementation.
- Online card payments are not enabled; payment is collected at the salon.
- WhatsApp consent is stored, but WhatsApp Cloud API delivery is not integrated yet.
- The admin page still contains demo data. There is no public admin bookings endpoint; add authentication before building the live admin dashboard.
- Before launch, verify actual services and schedule, add cancellation/rescheduling capacity release, and test concurrent booking requests.


## Booking email notifications

Booking confirmation and admin notification emails use the Resend API (no extra npm package required; Node.js 18+ provides `fetch`).

Configure these backend environment variables in local `.env` and your hosting provider:

- `RESEND_API_KEY`: API key from your Resend account.
- `EMAIL_FROM`: sender identity on a domain verified in Resend, for example `BeautyBloom <bookings@yourdomain.com>`.
- `ADMIN_NOTIFICATION_EMAIL`: salon owner's inbox for new-booking alerts.

The customer receives a confirmation email when they provide an email address. The salon owner receives a separate new-booking alert. Email delivery is best-effort: a provider outage does not undo a confirmed MongoDB booking. The booking API returns `emailDelivery` statuses for diagnostics.

For initial testing, Resend's onboarding sender is restricted to the account's verified recipient. For real customer delivery, verify a domain you control in Resend and use its sender address. Never expose the Resend API key in frontend JavaScript or commit it to Git.
