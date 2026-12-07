import { describe, it, expect, vi } from 'vitest'
import React from 'react'
import { renderToString } from 'react-dom/server'
import AccountPage, { AccountPageContent } from '@/app/account/page'
import { WalletPageContent } from '@/app/wallet/page'

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
  }),
  useSearchParams: () => ({
    get: vi.fn().mockReturnValue(null),
  }),
}))

describe('Profile / Account Page - Screenshot-matched UI', () => {
  it('renders the brand header on all account modes including create account and login', () => {
    const htmlLogin = renderToString(<AccountPageContent initialAuthMode="login" initialLoadingAuth={false} />)
    expect(htmlLogin).toContain('availability-header')
    expect(htmlLogin).toContain('aria-label="Open menu"')
    expect(htmlLogin).toContain('aria-label="Show password"')

    // User requirement: put the navigation header on top of CREATE YOUR ACCOUNT
    const htmlRegister = renderToString(
      <AccountPageContent initialAuthMode="register" initialLoadingAuth={false} />
    )
    expect(htmlRegister).toContain('availability-header')
    expect(htmlRegister).toContain('aria-label="Open menu"')
    expect(htmlRegister).toContain('aria-label="Show password"')
    expect(htmlRegister).toContain('/images/account-hero-illustration.png')
    expect(htmlRegister).toContain('mix-blend-multiply')
    expect(htmlRegister).not.toContain('Instant Wallet Refunds:')
  })

  it('renders the hero section with bold typography', () => {
    const html = renderToString(<AccountPage />)
    expect(html).not.toContain('01 / PROFILE')
    expect(html).not.toContain('01 / PASSENGER PROFILE')
    expect(html).toContain('availability-hero')
    expect(html).toContain('availability-hero-copy')
    expect(html).toContain('ACCOUNT.')
  })

  it('does not render the booking search card on the account / create account page', () => {
    const html = renderToString(<AccountPage />)
    expect(html).not.toContain('Find Available Buses')
    expect(html).not.toContain('Quick Journey Search')
  })

  it('renders session check placeholder in card stack awaiting client auth', () => {
    const html = renderToString(<AccountPage />)
    expect(html).toContain('Checking session...')
    expect(html).toContain('account-form')
    expect(html).toContain('max-w-[390px]')
  })

  it('renders Uday Travels Wallet remaining balance card and profile details when logged in', () => {
    const mockUser = {
      uid: 'user_123',
      displayName: 'Rahul Sharma',
      email: 'rahul@example.com',
      phoneNumber: '+919876543210',
    } as any

    const mockWallet = {
      balancePaise: 55000,
      availablePaise: 55000,
      balanceDisplay: '₹550.00',
      availableDisplay: '₹550.00',
    }

    const html = renderToString(
      <AccountPageContent
        initialUser={mockUser}
        initialLoadingAuth={false}
        initialWallet={mockWallet}
      />
    )

    expect(html).toContain('Uday Travels Wallet')
    expect(html).toContain('Remaining Balance')
    expect(html).toContain('₹550.00')
    expect(html).toContain('Wallet Balance')
    expect(html).toContain('Personal Profile')
    expect(html).toContain('Book Bus')
    expect(html).toContain('Automatically applies toward your next bus booking')
    expect(html).not.toContain('MY PASSENGER')
    expect(html).not.toContain('Account created successfully! Welcome to Uday Travels.')
    expect(html).not.toContain('> Active<')
    expect(html).toContain('Saved Travellers')
    expect(html).toContain('Add Co-Passenger')
  })

  it('renders sidebar overview dashboard without reward points and preserves font classes', () => {
    const mockUser = {
      uid: 'user_456',
      displayName: 'Chaitanya Sonawane',
      email: 'cs@example.com',
      phoneNumber: '+917972425676',
    } as any

    const mockWallet = {
      balancePaise: 75000,
      availablePaise: 75000,
      balanceDisplay: '₹750.00',
      availableDisplay: '₹750.00',
    }

    const html = renderToString(
      <AccountPageContent
        initialUser={mockUser}
        initialLoadingAuth={false}
        initialWallet={mockWallet}
      />
    )

    expect(html).toContain('font-jakarta')
    expect(html).toContain('Account Overview')
    expect(html).toContain('My Bookings')
    expect(html).toContain('Saved Passengers')
    expect(html).toContain('Profile Settings')
    expect(html).toContain('Edit Profile')
    expect(html).toContain('Total Bookings')
    expect(html).toContain('Upcoming Trips')
    expect(html).toContain('Wallet Balance')
    expect(html).toContain('Upcoming Journey')
    expect(html).toContain('View All Bookings')
    expect(html).not.toMatch(/reward\s*point/i)
  })

  it('renders editable Personal information window when settings tab is active', () => {
    const mockUser = {
      uid: 'user_settings_1',
      displayName: 'Chaitanya',
      email: 'chaitanya@example.com',
      phoneNumber: '+917972425676',
    } as any

    const html = renderToString(
      <AccountPageContent
        initialUser={mockUser}
        initialLoadingAuth={false}
        initialSection="settings"
      />
    )

    expect(html).toContain('Personal information')
    expect(html).toContain('Personal details')
    expect(html).toContain('Date of birth')
    expect(html).toContain('Contact details')
    expect(html).toContain('State of residence')
    expect(html).toContain('Required for GST tax invoicing')
    expect(html).toContain('+91 (IND)')
    expect(html).toContain('Save changes')
  })

  it('renders dedicated Uday Wallet page with live wallet value and without wallet transactions list', () => {
    const mockUser = {
      uid: 'user_wallet_1',
      displayName: 'Chaitanya',
      phoneNumber: '+917972425676',
    } as any

    const mockWallet = {
      balancePaise: 42000,
      availablePaise: 42000,
      balanceDisplay: '₹420.00',
      availableDisplay: '₹420.00',
    }

    const html = renderToString(
      <WalletPageContent
        initialUser={mockUser}
        initialLoadingAuth={false}
        initialWallet={mockWallet}
      />
    )

    expect(html).toContain('Uday Wallet')
    expect(html).toContain('₹420.00')
    expect(html).toContain('Available Wallet Value')
    expect(html).not.toContain('Wallet Transactions')
  })
})
