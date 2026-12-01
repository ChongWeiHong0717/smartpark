@AGENTS.md

# SmartPark

Web-based parking reservation and navigation system. The full requirements are in `docs/scope.md`. Read the relevant section before planning any feature.

## Stack

- Next.js (App Router) with TypeScript and Tailwind CSS
- Prisma ORM 7 (not 8) with the `@prisma/adapter-mariadb` driver adapter
- MariaDB from XAMPP: `smartpark` for development, `smartpark_test` for tests
- Vitest for tests
- Carpark map drawn as SVG from slot and node coordinates
- Authentication uses server-side sessions and hashed passwords. Propose the library in the Phase 1 plan.

## Commands

Add these to `package.json` as the pieces are set up, and keep this list accurate.

- `npm run dev` starts the app
- `npm run jobs` runs the timed rules (no-shows after the grace period, overstay flags with their fines, expiry of unspent compensation credit) every minute; `npm run jobs -- --once` runs one pass. Admins can also run them from the admin home
- `npm run db:migrate` creates and applies a migration on `smartpark` and regenerates the Prisma client. Restart `npm run dev` afterwards: the dev server caches the old client
- `npm run db:seed` loads sample data (demo accounts, two carpark layouts and RM 50 of credit for the demo customer); safe to rerun, it leaves edited layouts and existing credit history alone
- `npm test` runs tests against `smartpark_test` (migrations are applied automatically)
- `npm run lint` and `npx tsc --noEmit` check the code

## Rules

- Roles are `customer`, `security` and `admin`. Check them on the server in every page, server action and route handler. Hiding a button is not access control.
- Validate all input on the server.
- Booking timings, fees, penalties, credit amounts and expiry are configurable settings, never hard-coded.
- Slot assignment runs inside a database transaction with row locks (`SELECT ... FOR UPDATE`), so two bookings can never take the same slot.
- Overlap checks include the gap between bookings.
- Routes use Dijkstra on a directed graph. Assign the free, non-buffer slot with the shortest walk to a mall entrance, lift or escalator, then the shortest route from the entry gate (the only order for carparks without walk-in access points).
- Reservation status changes go through one service module that rejects invalid transitions.
- Business logic lives in server-side service modules, not in React components.
- The credit ledger is append-only. Calculate balances from its entries.
- Store money as integers in sen.
- Store times in UTC and show them in Asia/Kuala_Lumpur.
- Business time (booking windows, check-in/out, overstay, timed rules) comes from `appNow()` in `services/clock.ts`, never `new Date()`. Services take an optional `now` for tests. Sessions and audit `createdAt` stay on real time.
- `SIMULATED_CLOCK=on` in `.env` turns on a testing bar on every signed-in page that shifts `appNow()`; it is always off in production builds.
- Payment is simulated (credit top-ups and card payments at the exit gate). Do not add a real payment gateway.
- Database transactions that take row locks use READ COMMITTED, so reads after the lock see rows committed by the previous lock holder.
- Violation photos are stored outside `public/` and served only to the reporter, security and admins.
- No hardware, indoor positioning or number plate recognition.

## Way of working

- Build one phase at a time and stop when it is done.
- Write tests for every booking, status and money rule. Run database tests against `smartpark_test`.
- Run the tests before saying a task is finished.
- Explain any new package before installing it.
- Never commit `.env` files.
- If the scope is unclear or contradicts itself, ask instead of guessing.
