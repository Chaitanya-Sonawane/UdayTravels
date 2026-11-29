# Service 3: Payment Gateway, Razorpay & Uday Wallet

## Overview
Comprehensive payment and financial ledger service supporting both online Razorpay gateway processing (UPI, Netbanking, Cards) and zero-fee instant debit from the user's Uday Wallet.

## Connected Features & Endpoints
- `POST /api/create-order`: Initialize Razorpay payment order for ₹200 (20,000 paise).
- `POST /api/verify-payment`: Verify HMAC-SHA256 signature against Razorpay key secret.
- `POST /api/payments/create-order`: Provider-agnostic payment order creation.
- `POST /api/payments/verify`: Idempotent payment verification and ticket generation trigger.
- `POST /api/payments/webhook`: Webhook handler for `payment.captured` & `payment.failed`.
- `GET /api/wallet`: Fetch current user wallet balance and transaction ledger.
- `POST /api/wallet/release-hold`: Release hold on user funds if payment checkout cancels.

## Reliability & Fault Tolerance
- **Offline / Sandbox Resilience**: Auto-detects Razorpay network errors and provides synthetic test-mode order generation with zero downtime.
- **Idempotency Guarantee**: Payment verification hashes are strictly unique; duplicate callbacks return the existing confirmed ticket.
- **Instant Wallet Top-up & Debit**: ACID ledger transactions preventing negative balances.

## How to Run
```bash
npm install
npm run dev # Runs on port 3003
```
