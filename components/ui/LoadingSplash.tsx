export interface LoadingSplashProps {
  message?: string
}

export function LoadingSplash({ message = 'Loading...' }: LoadingSplashProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={message}
      style={{ backgroundColor: '#ffffff' }}
      className="fixed inset-0 z-[100] w-screen h-screen bg-white flex flex-col items-center justify-center gap-4 overflow-hidden p-6"
    >
      <div className="relative flex items-center justify-center w-14 h-14">
        <span className="absolute inset-0 rounded-full border-[3px] border-amber-200 border-t-[#F8B018] animate-spin" />
        <span className="w-7 h-7 rounded-lg bg-[#F8B018] text-[#0B0F19] font-black text-xs flex items-center justify-center tracking-tight">
          UT
        </span>
      </div>
      <p className="text-xs font-semibold tracking-wide text-slate-600">{message}</p>
    </div>
  )
}
