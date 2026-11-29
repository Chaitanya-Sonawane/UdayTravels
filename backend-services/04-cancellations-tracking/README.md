# Service 4: Cancellations, Refunds & Live GPS Tracking

## Overview
Automated ticket cancellation engine with strict policy enforcement, 25/75 financial split calculation, automated seat restoration into the live inventory, wallet refund credits, and real-time NH60 highway GPS bus telemetry.

## Connected Features & Endpoints
- `POST /api/tickets/[ticketNo]/cancel`: Validates passenger ownership and processes cancellation.
- `GET /api/tracking`: Provides live GPS coordinates, speed, ETA, and progress along Ahilyanagar ⇄ Pune highway.

## Cancellation & Refund Business Logic
- **Pre-Departure Policy Cutoff**: Cancellations allowed up to 2 hours prior to scheduled departure time (in Indian Standard Time UTC+05:30).
- **25% Cancellation Charge / 75% Refund**: Deducts ₹50 penalty per seat and credits ₹150 instantly back to the passenger's Uday Wallet.
- **Immediate Seat Release**: Releases held seats in real-time, instantly making them available to other travellers on the route.
- **Past Trips Protection**: Past departures are permanently locked to prevent fraudulent cancellation attempts.

## How to Run
```bash
npm install
npm run dev # Runs on port 3004
```
