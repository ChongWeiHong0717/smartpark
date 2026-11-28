# SmartPark Project Scope

Smart Parking Reservation and Navigation System

## Project overview

SmartPark is a web application where customers reserve a parking space, receive an assigned slot and follow a route to it. If that slot is occupied, the customer gets another slot immediately and the violation is investigated separately.

The project aims to make parking more convenient, reduce search time and resolve slot disputes consistently. All functions are software-based and need no parking hardware.

## Objectives

| Objective | Success criterion |
| --- | --- |
| Advance parking reservation | No slot is ever double-booked, including under simultaneous requests |
| Automatic slot assignment | Each confirmed booking receives the free slot nearest the entrance |
| Route guidance | Every assignable slot has a valid route from the entrance |
| Occupied-slot recovery | The customer is offered a replacement slot in the same session, if one is free |
| Violation reporting and verification | Every report records photo evidence, a decision and the deciding officer |
| Penalty and compensation | Every approved report creates a penalty record and a credit transaction |

## User roles

There are three roles, each limited to its own functions through role-based access control.

| Role | Responsibilities |
| --- | --- |
| Customer | Register, log in and add vehicle plate numbers. Browse carparks, book, pay (simulated), cancel and view reservations. Check in and out. Follow the route. Report an occupied slot with photos, track the report and use parking credits. |
| Security personnel | View reports and photo evidence, verify on site, approve or reject with a reason, record penalties against the offending plate and update case status. |
| Administrator | Manage customers, security accounts, carparks, slots, buffer slots and map data. Configure fees, booking rules, penalties and compensation. View reservations, reports, transactions and system records. |

## System modules

Seven modules cover the full cycle from booking to dispute resolution.

### A. Authentication and accounts

- Registration, login and role-based access for customer, security and administrator accounts.
- One or more vehicle plate numbers per customer, with one plate selected for each booking.

### B. Parking reservation

- Browse carparks and availability, then select a date, start time and end time.
- Assign the free, non-buffer slot with the shortest route from the entrance.
- Prevent overlapping reservations, including the gap between bookings.
- Show booking details, assigned slot and status; support cancellation, check-in and check-out.

### C. Parking slot management

- Create slots with unique identifiers and mark selected slots as buffer slots.
- Track each slot as available, reserved, occupied or unavailable.
- Derive occupancy from check-ins, check-outs and violation reports.

### D. Map and navigation

- Display a predefined carpark map with slots, roads and obstacles.
- Store navigation nodes and connections, including one-way lanes.
- Show a static route from the entrance to the assigned slot, without live position tracking.

### E. Violation reporting

- Report from an active reservation, with photos showing the vehicle plate and slot number.
- Allow one report per reservation and record the server upload time.
- Keep report status, security decision, reason and investigation notes.
- If the vehicle leaves before security arrives, allow approval only when the photos clearly show plate and slot. Otherwise, reject.

### F. Payment, penalty and compensation

- Simulate payment and keep a ledger of fees, refunds and credits.
- Record an administrator-configured penalty against the offending plate. For unregistered vehicles, the record is kept and collection is out of scope.
- On approval, award the configured credit amount automatically, whether or not the penalty is collected.
- Credits apply to future bookings, cannot be withdrawn and expire after 12 months.

### G. Administration

- Manage users, carparks, slots and map data through forms.
- Configure fees, booking rules, penalties and compensation.
- Monitor reservations, reports and transactions.

## Booking rules and statuses

Every reservation has one status, and the timing values below are proposed defaults that the administrator can change.

| Status | Meaning | Next status |
| --- | --- | --- |
| Pending payment | Slot held while the customer pays | Booked or Expired |
| Booked | Paid and confirmed | Checked in, Cancelled or No-show |
| Checked in | Customer has arrived | Completed, or Cancelled if the slot is occupied and no other is free |
| Completed | Customer has left | Final |
| Cancelled | Ended by the customer or the system | Final |
| No-show | Customer did not check in within the grace period | Final |
| Expired | Payment hold ran out | Final |

| Rule | Default |
| --- | --- |
| Payment hold | An unpaid booking expires after 10 minutes |
| Early check-in | Up to 15 minutes before the start time, if the slot is free |
| Grace period | No check-in within 15 minutes after the start marks a no-show, releases the slot and gives no refund |
| Cancellation | Full refund as credits up to 1 hour before the start; no cancellation after that |
| Gap between bookings | 15 minutes on the same slot |
| Overstay | No check-out by the end time flags the booking, charges a simulated overstay fee and keeps the slot occupied |
| Early check-out | Releases the slot, with no refund |

An overstay is a flag on a checked-in booking, not a separate status. It ends when the customer checks out or security confirms the vehicle has left.

## Workflows

The customer's parking is resolved first, and the violation case follows separately.

### Normal booking

1. Customer selects a carpark, vehicle, date and time.
2. System checks availability and holds the nearest free slot.
3. Customer completes simulated payment, and the booking is confirmed.
4. On arrival, the customer checks in and follows the route.
5. Customer checks out when leaving, and the booking is completed.

### Assigned slot is occupied

1. Customer submits a report with photos from the active reservation.
2. System immediately moves the booking to a free slot at no charge, using buffer slots first, and shows the new route.
3. If no slot is free, the booking is cancelled and the fee refunded as credits.
4. Security investigates and approves or rejects the report.
5. Approval records the penalty, awards credits and resolves the case. Rejection closes it with a reason.

Report statuses are Submitted, Under review, Approved and Rejected. A refund for having no free slot does not depend on the report decision.

## Non-functional requirements

| Area | Requirement |
| --- | --- |
| Security | Hashed passwords, server-side role checks, validated image uploads, and evidence visible only to the reporter, security and administrators |
| Usability | Mobile-friendly customer pages, since drivers use phones on arrival |
| Performance | Slot assignment and route display within 3 seconds under demonstration load |
| Reliability | Database transactions and row locking prevent two bookings from taking the same slot |
| Auditability | Status changes, security decisions and credit transactions are logged with user and time |

## Technical approach

The stack is Next.js with TypeScript, Prisma ORM 7 and a MariaDB database (XAMPP), with a responsive web front end.

- The carpark map is drawn from stored slot and node coordinates.
- Routes use Dijkstra's algorithm on a directed graph, so one-way lanes are respected.
- Slot assignment ranks free slots by that route distance.
- Timed rules such as payment expiry and no-shows run as scheduled jobs.

## Scope and limitations

The initial version covers up to two single-floor carparks with predefined layouts.

Excluded from the initial version:

- Physical parking sensors and ESP32 or other microcontroller integration.
- Automatic gate control and number plate recognition.
- Physical payment machines, real payment processing and penalty collection.
- Hardware-based real-time occupancy detection.
- Indoor positioning and live navigation.

A visual drag-and-drop map editor is a stretch goal. Simulated vehicle entry may be added for demonstration but is not core.

Occupancy relies on system records and user reports, so it can differ from the physical carpark.

## Expected outcome

A working web application that demonstrates booking, automatic assignment, route guidance, check-in and check-out, slot reassignment, violation verification, penalty records and credit compensation.
