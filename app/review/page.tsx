'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { LoadingSplash } from '@/components/ui/LoadingSplash'

export default function ReviewPage() {
  const router = useRouter()
  useEffect(() => {
    router.replace('/booking/summary')
  }, [router])

  return <LoadingSplash message="Preparing booking review..." />
}
