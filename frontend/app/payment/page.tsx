'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import ModernLoading from '@/components/ui/ModernLoading'

export default function PaymentPage() {
  const router = useRouter()
  useEffect(() => {
    router.replace('/booking/summary')
  }, [router])

  return (
    <ModernLoading
      message="Securing your payment session..."
      subMessage="Redirecting to Booking Summary"
      fullScreen={true}
    />
  )
}
