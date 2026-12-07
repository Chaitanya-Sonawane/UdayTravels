import React from 'react'

export default function Loading() {
  return (
    <div className="min-h-screen w-full bg-[#F8F9FA] text-slate-900 flex flex-col items-center justify-center p-6 font-jakarta animate-in fade-in duration-300">
      <div className="bg-white border border-gray-200/90 rounded-3xl px-10 py-8 shadow-sm flex flex-col items-center">
        <div className="relative w-16 h-16 flex items-center justify-center mb-4">
          {/* Outer warm amber pulse ring */}
          <div className="absolute inset-0 rounded-2xl bg-[#F8B018]/15 animate-ping" />
          {/* Clean white & amber spinner tile */}
          <div className="w-14 h-14 rounded-2xl bg-white border border-amber-200 shadow-xs flex items-center justify-center relative z-10">
            <div className="w-7 h-7 rounded-full border-[2.5px] border-amber-100 border-t-[#F8B018] animate-spin" />
          </div>
        </div>
        <div className="flex items-center gap-2 mb-1.5">
          <span
            className="w-5 h-5 rounded-md bg-[#F8B018] text-[#0B0F19] font-black text-[10px] flex items-center justify-center"
            style={{ backgroundColor: '#F8B018', color: '#0B0F19' }}
          >
            UT
          </span>
          <span className="text-xs font-black tracking-wider text-slate-900 uppercase">
            Uday Travels
          </span>
        </div>
        <p className="text-[11px] font-bold uppercase tracking-widest text-slate-500 font-mono">
          Loading...
        </p>
      </div>
    </div>
  )
}
