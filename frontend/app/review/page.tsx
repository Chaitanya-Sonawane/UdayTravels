'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import ModernLoading from '@/components/ui/ModernLoading'

export default function ReviewPage() {
  const router = useRouter()
  useEffect(() => {
    router.replace('/booking/summary')
  }, [router])

  return (
    <ModernLoading
      message="Loading booking details..."
      subMessage="Redirecting to Summary"
      fullScreen={true}
    />
  )
}
