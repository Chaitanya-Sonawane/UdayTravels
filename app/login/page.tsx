'use client'

import { Suspense, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { LoadingSplash } from '@/components/ui/LoadingSplash'
import { sanitizeRedirectPath } from '@/lib/auth/client-auth'

function LoginRedirect() {
  const router = useRouter()
  const searchParams = useSearchParams()

  useEffect(() => {
    const redirectUrl = sanitizeRedirectPath(searchParams.get('redirect'))
    const reauth = searchParams.get('reauth')
    const query = new URLSearchParams()
    query.set('mode', 'login')
    if (redirectUrl) query.set('redirect', redirectUrl)
    if (reauth === '1') query.set('reauth', '1')
    router.replace(`/account?${query.toString()}`)
  }, [router, searchParams])

  return <LoadingSplash message="Redirecting to login..." />
}

export default function LoginPage() {
  return (
    <Suspense fallback={<LoadingSplash message="Loading login..." />}>
      <LoginRedirect />
    </Suspense>
  )
}
