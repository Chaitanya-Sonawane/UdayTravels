'use client'

import { Suspense, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import ModernLoading from '@/components/ui/ModernLoading'

function LoginRedirect() {
  const router = useRouter()
  const searchParams = useSearchParams()

  useEffect(() => {
    const redirectUrl = searchParams.get('redirect')
    const query = new URLSearchParams()
    query.set('mode', 'login')
    if (redirectUrl) query.set('redirect', redirectUrl)
    router.replace(`/account?${query.toString()}`)
  }, [router, searchParams])

  return (
    <ModernLoading
      message="Redirecting to Login..."
      subMessage="Uday Travels Account Portal"
      fullScreen={true}
    />
  )
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <ModernLoading
          message="Opening Login..."
          subMessage="Uday Travels Account Portal"
          fullScreen={true}
        />
      }
    >
      <LoginRedirect />
    </Suspense>
  )
}
