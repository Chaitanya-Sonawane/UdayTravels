import { afterEach, describe, expect, it, vi } from 'vitest'
import { openCheckout, type CheckoutOptions } from '../lib/razorpay-client'

function checkoutOptions(): CheckoutOptions {
  return {
    key: 'rzp_test_example',
    order_id: 'order_example',
    amount: 20000,
    currency: 'INR',
    name: 'Uday Travels',
    description: 'Test booking',
    handler: vi.fn(),
    onPaymentFailed: vi.fn(),
  }
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('production Razorpay checkout', () => {
  it('opens once when the official checkout script loads slowly', () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('NEXT_PUBLIC_RAZORPAY_MOCK', 'true')
    vi.useFakeTimers()
    const browser: Record<string, unknown> = {}
    vi.stubGlobal('window', browser)
    vi.stubGlobal('document', { querySelector: () => ({}) })
    const options = checkoutOptions()
    openCheckout(options)
    vi.advanceTimersByTime(1500)

    const open = vi.fn()
    browser.Razorpay = class {
      open = open
      on() {}
    }
    vi.advanceTimersByTime(10_000)

    expect(open).toHaveBeenCalledTimes(1)
    expect(options.handler).not.toHaveBeenCalled()
    expect(options.onPaymentFailed).not.toHaveBeenCalled()
  })

  it('reports an unavailable checkout without fabricating a payment', () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.useFakeTimers()
    vi.stubGlobal('window', {})
    vi.stubGlobal('document', { querySelector: () => ({}) })
    const options = checkoutOptions()
    openCheckout(options)
    vi.advanceTimersByTime(12_000)

    expect(options.onPaymentFailed).toHaveBeenCalledTimes(1)
    expect(options.onPaymentFailed).toHaveBeenCalledWith(expect.objectContaining({
      error: expect.objectContaining({ code: 'CHECKOUT_UNAVAILABLE' }),
    }))
    expect(options.handler).not.toHaveBeenCalled()
  })
})
