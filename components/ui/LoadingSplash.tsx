export interface LoadingSplashProps {
  message?: string
  loop?: boolean
  fading?: boolean
  onEnded?: () => void
}

export function LoadingSplash({
  message = 'Loading...',
  loop = true,
  fading = false,
  onEnded,
}: LoadingSplashProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={message}
      style={{ backgroundColor: '#ffffff' }}
      className={`fixed inset-0 z-[200] w-screen h-screen bg-white flex items-center justify-center overflow-hidden p-6 transition-opacity duration-300 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <video
        src="/uday-travels-loading.mp4"
        autoPlay
        loop={loop}
        muted
        playsInline
        preload="auto"
        onEnded={onEnded}
        aria-hidden="true"
        style={{ backgroundColor: '#ffffff' }}
        className="w-full max-w-2xl h-auto object-contain bg-white pointer-events-none select-none"
      />
    </div>
  )
}
