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
      className="fixed inset-0 z-[100] w-screen h-screen bg-white flex items-center justify-center overflow-hidden p-6"
    >
      <video
        src="/uday-travels-loading.mp4"
        autoPlay
        loop
        muted
        playsInline
        preload="auto"
        aria-hidden="true"
        style={{ backgroundColor: '#ffffff' }}
        className="w-full max-w-2xl h-auto object-contain bg-white pointer-events-none select-none"
      />
    </div>
  )
}
