import React from 'react'

export default function Loading() {
  return (
    <div className="fixed inset-0 z-[9999] min-h-screen w-full bg-[#FDFBF7] text-slate-900 flex flex-col items-center justify-center p-6 font-jakarta select-none animate-in fade-in duration-200">
      {/* Soft Ambient Background Glow */}
      <div className="absolute w-80 h-80 rounded-full bg-amber-400/10 blur-3xl pointer-events-none" />
      <div className="absolute w-56 h-56 rounded-full bg-yellow-300/15 blur-2xl pointer-events-none -translate-y-8" />

      {/* Modern Center Loading Emblem */}
      <div className="relative flex flex-col items-center z-10">
        {/* Emblem Card with Orbiting Dual-Ring Spinner */}
        <div className="relative w-20 h-20 rounded-3xl bg-white border border-amber-200/90 shadow-xl shadow-amber-950/5 flex items-center justify-center mb-6">
          {/* Subtle Outer Glowing Spinner */}
          <div className="absolute -inset-2.5 rounded-[28px] border-2 border-amber-100 border-t-[#F8B018] animate-spin" />
          
          {/* Brand UT Emblem */}
          <div className="w-12 h-12 rounded-2xl bg-[#0B0F19] text-[#F8B018] flex items-center justify-center font-black text-base tracking-wider shadow-sm">
            UT
          </div>
        </div>

        {/* Brand Name */}
        <h2 className="text-sm font-black tracking-[0.28em] text-slate-900 uppercase font-jakarta">
          UDAY TRAVELS
        </h2>

        {/* Status Line with Animated Dots */}
        <p className="text-xs font-semibold text-slate-500 mt-1.5 flex items-center gap-1.5">
          <span>Loading</span>
          <span className="inline-flex gap-0.5">
            <span className="w-1 h-1 rounded-full bg-amber-500 animate-bounce [animation-delay:-0.3s]" />
            <span className="w-1 h-1 rounded-full bg-amber-500 animate-bounce [animation-delay:-0.15s]" />
            <span className="w-1 h-1 rounded-full bg-amber-500 animate-bounce" />
          </span>
        </p>

        {/* Golden Progress Indicator Line */}
        <div className="w-36 h-1 bg-amber-100/90 rounded-full overflow-hidden mt-4">
          <div className="h-full bg-gradient-to-r from-amber-400 via-[#F8B018] to-amber-500 rounded-full w-2/3 animate-[pulse_1.2s_ease-in-out_infinite]" />
        </div>

        {/* Route Badge */}
        <div className="mt-8 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-slate-200/90 shadow-2xs text-[11px] font-bold text-slate-600">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span>Pune ⇄ Ahilyanagar NH60 Express</span>
        </div>
      </div>
    </div>
  )
}
