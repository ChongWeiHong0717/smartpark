# SmartPark Project Scope

Smart Parking Reservation and Navigation System

## Project overview

SmartPark is a web application where customers reserve a parking space, receive an assigned slot and follow a route to it. If that slot is occupied, the customer gets another slot immediately and the violation is investigated separately.

The project aims to make parking more convenient, reduce search time and resolve slot disputes consistently. All functions are software-based and need no parking hardware.

## Objectives

| Objective | Success criterion |
| --- | --- |
| Advance parking reservation | No slot is ever double-booked, including under simultaneous requests |
| Automatic slot assignment | Each confirmed booking receives the free slot with the shortest walk to a mall entrance, lift or escalator |
| Route guidance | Every assignable slot has a valid route from the entrance |
| Occupied-slot recovery | The customer is offered a replacement slot in the same session, if one is free |
| Violation reporting and verification | Every report records photo evidence, a decision and the deciding officer |
| Penalty and compensation | Every approved report creates a penalty record and a compensation that, once approved by an administrator, becomes a credit transaction |

## User roles

There are three roles, each limited to its own functions through role-based access control.

| Role | Responsibilities |
| --- | --- |
| Customer | Register, log in and add vehicle plate numbers. Top up parking credits (simulated payment). Browse carparks, book (paid from credits), cancel and view reservations. Check in and out. Follow the route. Report an occupied slot with photos and track the report. |
| Security personnel | View reports and photo evidence, verify on site, approve or reject with a reason, record penalties against the offending plate and update case status. Confirm overstaying cars have left and record overstay charges paid at the security office. |
| Administrator | Manage customers, security accounts, carparks, slots, buffer slots and map data. Configure fees, booking rules, penalties and compensation. View reservations, reports, transactions and system records. |

## System modules

Seven modules cover the full cycle from booking to dispute resolution.

### A. Authentication and accounts

- Registration, login and role-based access for customer, security and administrator accounts.
- One or more vehicle plate numbers per customer, with one plate selected for each booking.

### B. Parking reservation

- Browse carparks and availability, then select a date, start time and end time.
- Assign the free, non-buffer slot with the shortest walk to a mall entrance, lift or escalator. Ties, and carparks without any, go to the shortest route from the entry gate.
- Prevent overlapping reservations, including the gap between bookings.
- Show booking details, assigned slot and status; support cancellation, check-in and check-out.

### C. Parking slot management

- Create slots with unique identifiers and mark selected slots as buffer slots.
- Track each slot as available, reserved, occupied or unavailable, and show it live on the carpark map (plates and bookings visible to security and administrators only).
- Derive occupancy from check-ins, check-outs and violation reports.

### D. Map and navigation

- Display a predefined carpark map with slots, roads and obstacles.
- Store navigation nodes and connections, including one-way lanes.
- Show a static route from the entrance to the assigned slot, without live position tracking.
- Mark mall entrances, lifts and escalators on the map, and show the walk from the assigned slot to the nearest one.

### E. Violation reporting

- Report from an active reservation, with photos showing the vehicle plate and slot number.
- Allow one report per reservation and record the server upload time.
- Keep report status, security decision, reason and investigation notes.
- If the vehicle leaves before security arrives, allow approval only when the photos clearly show plate and slot. Otherwise, reject.

### F. Credits, payment, penalty and compensation

- Customers pay for parking with credits. They top up credits in the app through a simulated payment; no real payment gateway is used.
- Booking deducts the fee from credits immediately. A booking is refused when the balance is too low, and the customer is pointed to top up.
- The fee is the carpark's hourly rate for every started hour of the chosen duration.
- Keep an append-only ledger of top-ups, booking charges, refunds, overstay charges and compensation. Balances are calculated from it.
- Overstay is charged at check-out at an administrator-configured higher rate per started hour, taken from credits. Any part the credits do not cover is recorded as an outstanding charge. The customer pays it by card at the exit gate (simulated) or at the security office, where security records it. New bookings are blocked until it is paid. The balance never goes below zero.
- Record an administrator-configured penalty against the offending plate. A registered customer with an unpaid penalty cannot check out or make new bookings until they pay it online (simulated card) or at the security office. For unregistered vehicles, the record is kept and collection is out of scope.
- On approval, create compensation for the reporter, whether or not the penalty is collected: an administrator-configured number of hours (default 2) at the reported booking's hourly rate. An administrator must approve it before the credit is added, so reports made for fun earn nothing; declining needs a reason. The reporter is notified in the app at each step.
- Credits cannot be withdrawn. Topped-up and refunded credits never expire; compensation credits expire after a configurable period (default 12 months).

### G. Administration

- Manage users, carparks, slots and map data through forms.
- Configure fees, booking rules, penalties and compensation.
- Monitor reservations, reports and transactions.

## Booking rules and statuses

Every reservation has one status, and the timing values below are proposed defaults that the administrator can change.

| Status | Meaning | Next status |
| --- | --- | --- |
| Booked | Paid from credits and confirmed | Checked in, Cancelled or No-show |
| Checked in | Customer has arrived | Completed, or Cancelled if the slot is occupied and no other is free |
| Completed | Customer has left | Final |
| Cancelled | Ended by the customer or the system | Final |
| No-show | Customer did not check in within the grace period | Final |

| Rule | Default |
| --- | --- |
| Booking step | Start times and durations move in 15-minute steps |
| Fee | Hourly rate for every started hour |
| Early check-in | Up to 15 minutes before the start time. Check-in stands for the plate scanner at the entrance, so it does not depend on the slot being free; an occupied slot is handled by a report |
| Grace period | No check-in within 15 minutes after the start marks a no-show, releases the slot and gives no refund |
| Cancellation | Full refund as credits up to 1 hour before the start; no cancellation after that |
| Gap between bookings | 15 minutes on the same slot |
| Overstay | No check-out by the end time flags the booking and keeps the slot occupied. At check-out, every started hour past the end is charged at 200% of the hourly rate from credits; any shortfall is paid at the exit gate or security office. A flat overstay penalty (default RM 50) is also recorded when the overstay is flagged; until it is paid, check-out and new bookings are blocked |
| Early check-out | Releases the slot, with no refund |

An overstay is a flag on a checked-in booking, not a separate status. It ends when the customer checks out or security confirms the vehicle has left.

## Workflows

The customer's parking is resolved first, and the violation case follows separately.

### Normal booking

1. Customer tops up credits if needed (simulated payment).
2. Customer selects a carpark, vehicle, date, start time and duration.
3. System assigns the nearest free slot and deducts the fee from credits in one step, and the booking is confirmed.
4. On arrival, the customer checks in and follows the route.
5. Customer checks out when leaving, and the booking is completed. A late check-out is charged the overstay fee from credits, and any shortfall is paid at the exit gate or security office.

### Assigned slot is occupied

1. Customer submits a report with photos from the active reservation.
2. System immediately moves the booking to a free slot at no charge, using buffer slots first, and shows the new route.
3. If no slot is free, the booking is cancelled and the fee refunded as credits.
4. Security investigates and approves or rejects the report.
5. Approval records the penalty, resolves the case and sends the reporter's compensation to an administrator, who approves it (credits are added) or declines it with a reason. Rejection closes the case with a reason.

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
- Slot assignment ranks free slots by walking distance to the nearest mall entrance, lift or escalator, then by that route distance.
- Timed rules such as no-shows, overstay flags and credit expiry run as scheduled jobs. Credit expiry arrives with compensation credits, the only credits that expire.
- For testing and demonstration, a simulated clock (development only) can shift the app's time.

## Scope and limitations

The initial version covers up to two single-floor carparks with predefined layouts.

Excluded from the initial version:

- Physical parking sensors and ESP32 or other microcontroller integration.
- Automatic gate control and number plate recognition.
- Physical payment machines and real payment processing (top-ups, gate card payments and penalty payments are simulated), and collecting penalties from unregistered vehicles.
- Hardware-based real-time occupancy detection.
- Indoor positioning and live navigation.

A visual drag-and-drop map editor is a stretch goal. Simulated vehicle entry may be added for demonstration but is not core.

Occupancy relies on system records and user reports, so it can differ from the physical carpark.

## Expected outcome

A working web application that demonstrates credit top-ups, booking paid from credits, automatic assignment, route guidance, check-in and check-out, live slot status, slot reassignment, violation verification, penalty records and payment, credit compensation and in-app notifications.
