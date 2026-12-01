import React from 'react'
import { ShieldAlert, Clock } from 'lucide-react'

export default function DriverPortalRestrictedPage() {
  return (
    <main className="min-h-screen bg-[#F8FAFC] text-gray-950 flex items-center justify-center p-4 font-jakarta">
      <div className="w-full max-w-md bg-white border border-amber-200 rounded-3xl p-7 sm:p-8 shadow-sm text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 text-[#D97706] flex items-center justify-center mx-auto">
          <ShieldAlert size={28} />
        </div>
        <div className="space-y-1.5">
          <span className="inline-block text-[10px] font-black uppercase tracking-widest text-[#B45309] bg-amber-50 px-2.5 py-0.5 rounded-full">
            Restricted Driver Portal
          </span>
          <h1 className="text-xl font-black text-gray-950 m-0">
            Admin Dispatch Link Required
          </h1>
          <p className="text-xs sm:text-sm text-gray-600 m-0 leading-relaxed">
            This Driver Webapp cannot be opened directly. Please use the unique trip link shared from the Uday Travels Admin Panel.
          </p>
        </div>
        <div className="rounded-2xl bg-gray-50 border border-gray-200 p-3.5 text-xs text-gray-600 flex items-center justify-center gap-2">
          <Clock size={14} className="text-[#D97706] shrink-0" />
          <span>Driver trip links activate automatically 1 hour before departure.</span>
        </div>
      </div>
    </main>
  )
}
