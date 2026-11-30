'use client'

import { Suspense, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'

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
    <div className="min-h-screen bg-[#0B0F19] flex items-center justify-center p-4">
      <div className="w-8 h-8 rounded-full border-2 border-[#F8B018] border-t-transparent animate-spin" />
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginRedirect />
    </Suspense>
  )
}
