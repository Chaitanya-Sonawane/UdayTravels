/**
 * Uday Travels API Gateway Configuration
 * Defines routing registry, microservice endpoints, rate limits, and timeouts
 */

export interface ServiceEndpoint {
  name: string
  prefix: string
  targetUrl: string
  timeoutMs: number
  retryCount: number
  rateLimitPerMinute: number
}

export const GATEWAY_CONFIG = {
  port: parseInt(process.env.GATEWAY_PORT || '3000', 10),
  host: process.env.GATEWAY_HOST || '0.0.0.0',
  environment: process.env.NODE_ENV || 'production',
  cors: {
    origin: process.env.CORS_ALLOWED_ORIGINS ? process.env.CORS_ALLOWED_ORIGINS.split(',') : ['*'],
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-Request-Id', 'x-admin-key'],
  },
  services: {
    booking: {
      name: 'Booking & Passenger Service',
      prefix: '/api/bookings',
      targetUrl: process.env.BOOKING_SERVICE_URL || 'http://localhost:3001',
      timeoutMs: 8000,
      retryCount: 2,
      rateLimitPerMinute: 120,
    },
    inventory: {
      name: 'Seats & Inventory Engine',
      prefix: '/api/availability',
      targetUrl: process.env.INVENTORY_SERVICE_URL || 'http://localhost:3002',
      timeoutMs: 6000,
      retryCount: 3,
      rateLimitPerMinute: 300,
    },
    payments: {
      name: 'Payment & Wallet Gateway',
      prefix: '/api/payments',
      targetUrl: process.env.PAYMENT_SERVICE_URL || 'http://localhost:3003',
      timeoutMs: 12000,
      retryCount: 1, // Idempotent only
      rateLimitPerMinute: 60,
    },
    cancellations: {
      name: 'Cancellations & Tracking Service',
      prefix: '/api/tickets',
      targetUrl: process.env.CANCELLATION_SERVICE_URL || 'http://localhost:3004',
      timeoutMs: 8000,
      retryCount: 2,
      rateLimitPerMinute: 90,
    },
    admin: {
      name: 'Admin Governance & Auth Service',
      prefix: '/api/admin',
      targetUrl: process.env.ADMIN_SERVICE_URL || 'http://localhost:3005',
      timeoutMs: 15000,
      retryCount: 2,
      rateLimitPerMinute: 180,
    },
  } as Record<string, ServiceEndpoint>,
}
