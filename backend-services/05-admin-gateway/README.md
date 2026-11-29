# Service 5: Admin Operations Console & Unified API Gateway

## Overview
Administrative operations, dispatch control sheet, audit logs, authentication, and the core **API Gateway Router** that orchestrates and protects all 5 backend microservices.

## Connected Features & Endpoints
- `GET /api/health`: Unified API Gateway health check returning status of all 5 services.
- `GET /api/admin/schedule` & `POST`: 30-day bus departure active/inactive scheduling toggles.
- `POST /api/admin/manual-booking`: Offline counter desk ticketing with cash collection.
- `GET /api/admin/manifest`: Live passenger manifest with seat numbers, contact info, and boarding status.
- `GET /api/admin/manifest/pdf`: Downloadable printable passenger manifest PDF for bus conductor.
- `GET /api/admin/payments`: Transaction audit ledger with transaction ID, amount, and exact booking timestamp.
- `GET /api/admin/cancellations`: Cancellation audit ledger with total refund amounts and origin.
- `GET /api/admin/tickets`: Global ticket lookup and status overrides.
- `POST /api/auth/login` & `POST /api/auth/register`: User and administrator authentication.

## API Gateway Architecture (`gateway/`)
- **`gateway/config.ts`**: Central service registry defining routing prefixes, timeouts, retry counts, and rate limits.
- **`gateway/router.ts`**: High-performance reverse-proxy dispatcher with in-memory IP rate limiting (e.g. 120-300 req/min), circuit breaker, and standardized error responses.
- **`gateway/server.ts`**: Standalone HTTP gateway server.

## How to Run
```bash
# Run Admin Service:
npm run dev # Runs on port 3005

# Run Unified API Gateway:
npm run gateway # Runs on port 3000, routing to all 5 services
```
