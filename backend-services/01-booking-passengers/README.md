# Service 1: Booking & Passenger Management Service

## Overview
Handles the complete passenger booking lifecycle, passenger data validation, saved co-travellers list, verifiable QR boarding passes, and printable PDF ticket generation.

## Connected Features & Endpoints
- `POST /api/bookings`: Create and confirm new bus reservations with ₹200 flat fare.
- `GET /api/bookings/[id]/status`: Real-time status lookup for pending/confirmed bookings.
- `GET /api/tickets/[ticketNo]`: Digital pass data with passenger names and boarding stop.
- `GET /api/tickets/[ticketNo]/pdf`: Server-rendered downloadable React-PDF ticket dispatch sheet.
- `GET /api/account/passengers`: List saved passengers for rapid 1-click auto-fill.
- `POST /api/account/passengers`: Add or update passenger records.

## Reliability & Fault Tolerance
- **Atomic Double-Booking Guard**: Validates seat availability with concurrent transaction checks.
- **Offline Pass Accessibility**: Tickets are cached for offline retrieval with verifiable HMAC signature.
- **Calendar Invite (ICS)**: Auto-attaches RFC-5545 calendar alerts with scheduled departure times.

## How to Run
```bash
npm install
npm run dev # Runs on port 3001
```
