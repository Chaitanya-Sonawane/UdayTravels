'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { LoadingSplash } from '@/components/ui/LoadingSplash'

export default function PaymentPage() {
  const router = useRouter()
  useEffect(() => {
    router.replace('/booking/summary')
  }, [router])

  return <LoadingSplash message="Redirecting to secure checkout..." />
}
