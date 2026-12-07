export interface HomeStatMetric {
  id: string
  endValue: number
  decimals?: number
  prefix?: string
  suffix: string
  label: string
  sublabel: string
}

export interface BusinessSettings {
  companyName: string
  contactPhone: string
  secondaryPhone: string
  whatsappNumber: string
  supportEmail: string
  address: string
  workingHours: string
  farePerSeat: number
  cancellationPolicy: {
    ahmednagarToPuneCutoffHours: number
    puneToAhmednagarSameDayAllowed: boolean
  }
  upiId: string
  emergencyHelpline: string
  heroTagline: string
  heroHeadline: string
  heroSubtitle: string
  footerTagline: string
  announcementBanner: string
  statsEyebrow: string
  homeStats: HomeStatMetric[]
  updatedAt: string
}

export const DEFAULT_HOME_STATS: HomeStatMetric[] = [
  {
    id: 'passengers',
    endValue: 400,
    decimals: 0,
    suffix: '+',
    label: 'Passengers per month',
    sublabel: 'Safe, punctual journeys between Ahilyanagar & Pune',
  },
  {
    id: 'ontime',
    endValue: 98.2,
    decimals: 1,
    suffix: '%',
    label: 'On-time departure rate',
    sublabel: 'Highway transit tracked via real-time GPS',
  },
  {
    id: 'buses',
    endValue: 4,
    decimals: 0,
    suffix: '+',
    label: 'Buses in daily operation',
    sublabel: 'Modern 44 & 55-seater air-conditioned coaches',
  },
  {
    id: 'reviews',
    endValue: 4.9,
    decimals: 1,
    suffix: '★',
    label: 'Customer review rating',
    sublabel: 'Over 10,000+ verified passenger reviews',
  },
]

export const DEFAULT_SETTINGS: BusinessSettings = {
  companyName: 'Uday Travels',
  contactPhone: '+91 98900 66580',
  secondaryPhone: '+91 98765 43210',
  whatsappNumber: '9890066580',
  supportEmail: 'udaytravels6787@gmail.com',
  address:
    'Shop No. 13, Santachaya Apartment, Opposite Kohinoor Maangal Karyalaya, Gulmohar Road, Savedi, Ahilyanagar, Maharashtra 414003',
  workingHours: 'Daily 05:00 AM – 10:30 PM',
  farePerSeat: 200,
  cancellationPolicy: {
    ahmednagarToPuneCutoffHours: 4,
    puneToAhmednagarSameDayAllowed: false,
  },
  upiId: 'udaytravels@upi',
  emergencyHelpline: '1800-209-8329',
  heroTagline: 'PUNE ⇄ AHILYANAGAR',
  heroHeadline: 'MAKE THE ROAD YOURS.',
  heroSubtitle: 'Thoughtfully timed, quietly comfortable, always moving.',
  footerTagline:
    'Your trusted travel partner for safe, comfortable, and affordable daily express journeys between Ahilyanagar and Pune.',
  announcementBanner: '',
  statsEyebrow: 'UDAY TRAVELS PERFORMANCE METRICS',
  homeStats: DEFAULT_HOME_STATS,
  updatedAt: '2026-12-01T00:00:00.000Z',
}
