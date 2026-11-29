# Service 2: Inventory, Trips & Real-Time Seat Engine

## Overview
High-concurrency bus inventory management engine for the Pune ⇄ Ahilyanagar highway corridor. Features dynamic 44-seater (2+2) and 55-seater (2+3) seat grids, temporary 10-minute hold locking, and gender-sensitive neighbour protection rules.

## Connected Features & Endpoints
- `GET /api/availability?route=AHM_PUN&date=YYYY-MM-DD`: Real-time active trips with ₹200 flat fare.
- `GET /api/availability/stream`: Server-Sent Events (SSE) live push stream for schedule updates.
- `GET /api/seats?tripId=...`: Real-time seat matrix (rows A through J, columns 1 to 5).
- `POST /api/seats/hold`: Acquire temporary 10-minute hold lock during checkout.
- `POST /api/seats/release`: Instant release of held seats when user backs out.
- `GET /api/seats/stream`: Live seat state updates stream (available, male, female, blocked).
- `GET /api/trips`: Daily bus departure catalogue.
- `GET /api/routes`: Route points (exactly 20 Ahilyanagar boarding points, 12 Pune drop hubs).

## Reliability & Fault Tolerance
- **Gender Neighbour Protection**: Prevents male passenger booking directly adjacent to solo female seats unless part of the same booking.
- **TTL Hold Expiration**: Auto-releases expired holds via background timer without blocking other travellers.
- **SSE Fallback**: Gracefully falls back to short-polling if client connection drops.

## How to Run
```bash
npm install
npm run dev # Runs on port 3002
```
