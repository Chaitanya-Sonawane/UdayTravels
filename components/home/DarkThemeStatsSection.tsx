'use client'

import { DEFAULT_HOME_STATS } from '@/lib/config/site-settings'
import { useSiteSettings } from '@/lib/client/site-settings'
import { useUserLanguage } from '@/lib/i18n/user-language'

function localizeStatLabel(label: string, sublabel: string, isMr: boolean) {
  if (!isMr) return { label, sublabel }
  const l = label.toLowerCase()
  if (l.includes('passenger')) {
    return {
      label: 'दरमहा आनंदी प्रवासी',
      sublabel: 'अहिल्यानगर आणि पुणे दरम्यान रोजचा सुरक्षित प्रवास',
    }
  }
  if (l.includes('on-time') || l.includes('punctual') || l.includes('arrival')) {
    return {
      label: 'वेळेवर बस सुटण्याची खात्री',
      sublabel: 'योग्य वेळी सुटणारी आणि वेळेवर पोहोचणारी बस सेवा',
    }
  }
  if (l.includes('bus') || l.includes('departures') || l.includes('coach') || l.includes('trip')) {
    return {
      label: 'दररोजच्या नियमित बसेस',
      sublabel: 'सकाळी आणि संध्याकाळी दोन्ही बाजूंनी थेट सेवा',
    }
  }
  if (l.includes('rating') || l.includes('review') || l.includes('star') || l.includes('satisfaction')) {
    return {
      label: 'प्रवाशांचा विश्वास आणि रेटिंग',
      sublabel: 'स्वच्छ बसेस, नम्र चालक आणि उत्तम प्रवास अनुभव',
    }
  }
  return { label, sublabel }
}

function inferDecimals(val: number, fallback?: number): number {
  const str = String(val)
  if (str.includes('.')) {
    return Math.min(2, str.split('.')[1]?.length || 0)
  }
  return typeof fallback === 'number' && !str.includes('.') ? 0 : fallback || 0
}

function StatValue({
  endValue,
  decimals = 0,
  prefix = '',
  suffix = '',
}: {
  endValue: number
  decimals?: number
  prefix?: string
  suffix?: string
}) {
  const formattedNumber =
    decimals > 0
      ? endValue.toFixed(decimals)
      : Math.floor(endValue).toLocaleString('en-IN')

  return (
    <span className="inline-flex items-baseline">
      {prefix && <span>{prefix}</span>}
      <span>{formattedNumber}</span>
      {suffix && (
        <span className="text-[#F8B018] ml-0.5 font-sans font-black select-none">
          {suffix}
        </span>
      )}
    </span>
  )
}

export default function DarkThemeStatsSection() {
  const siteSettings = useSiteSettings()
  const { isMr } = useUserLanguage()
  const stats =
    Array.isArray(siteSettings.homeStats) && siteSettings.homeStats.length > 0
      ? siteSettings.homeStats
      : DEFAULT_HOME_STATS
  return (
    <section
      id="live-stats"
      className="w-full bg-[#0B0F19] text-white border-t border-b border-white/10 relative overflow-hidden font-chakra"
      style={{ fontFamily: "'Chakra Petch', sans-serif" }}
    >
      {/* Background Subtle Gradient & Grid Accent */}
      <div className="absolute inset-0 bg-radial-at-t from-[#F8B018]/5 via-transparent to-transparent pointer-events-none" />
      <div className="absolute inset-0 opacity-[0.03] bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:24px_24px] pointer-events-none" />

      <div>
        <div className="max-w-[1360px] mx-auto px-5 sm:px-8 md:px-12 py-14 sm:py-16 md:py-20 relative z-10">
          {/* Subtle Brand Tag Header */}
          <div>
            <div className="flex items-center gap-2.5 mb-8 sm:mb-10 text-white/70">
              <span
                className="brand-logo-mark w-7 h-7 rounded-lg bg-[#F8B018] text-[#0B0F19] font-black flex items-center justify-center font-sans tracking-tight text-xs shadow-xs shrink-0"
                style={{ backgroundColor: '#F8B018', color: '#0B0F19', fontWeight: 900 }}
              >
                UT
              </span>
              <span className="text-xs uppercase tracking-[0.2em] font-extrabold text-[#F8B018] font-sans">
                {isMr ? 'उदय ट्रॅव्हल्स सेवा आकडेवारी' : (siteSettings.statsEyebrow || 'UDAY TRAVELS PERFORMANCE METRICS')}
              </span>
            </div>
          </div>

          {/* Vertical Stat Cards in responsive 4-column grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 sm:gap-10 lg:gap-12 items-start">
            {stats.map((stat, idx) => {
              const loc = localizeStatLabel(stat.label, stat.sublabel, isMr)
              return (
                <div
                  key={stat.id}
                  className={`flex flex-col justify-between h-full group ${
                    idx !== stats.length - 1 ? 'lg:border-r lg:border-white/10 lg:pr-10' : ''
                  }`}
                >
                  {/* Stat Value */}
                  <div className="text-5xl sm:text-6xl md:text-7xl lg:text-[76px] font-extrabold tracking-[-0.03em] leading-none text-white transition-transform duration-300 group-hover:translate-x-1">
                    <StatValue
                      endValue={Number(stat.endValue) || 0}
                      decimals={inferDecimals(Number(stat.endValue) || 0, stat.decimals)}
                      prefix={stat.prefix}
                      suffix={stat.suffix}
                    />
                  </div>

                  {/* Label in Vertical Stack */}
                  <div className="mt-4 pt-3 border-t border-white/10 space-y-1.5">
                    <h4 className="text-base sm:text-lg font-bold text-white tracking-tight leading-snug">
                      {loc.label}
                    </h4>
                    <p className="text-xs sm:text-[13px] text-white/50 leading-relaxed font-sans font-normal">
                      {loc.sublabel}
                    </p>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </section>
  )
}
