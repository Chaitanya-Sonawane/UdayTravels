export interface StopLocationMeta {
  canonicalName: string
  city: 'Ahilyanagar' | 'Pune'
  aliases: readonly string[]
  landmark: string
  mapUrl: string
  lat?: number
  lng?: number
}

export const OFFICE_MAP_URL =
  'https://maps.google.com/?q=SHOP+NO+13,+Uday+Travels,+SANTCHAYA+Apartment,+Gulmohar+Rd,+opposite+Kohinoor+Mangal+Karyalaya,+Savedi,+Ahilyanagar,+Maharashtra+414003&ftid=0x3bdcba8514bd21b1:0x9427c6885d8a86dd'

function pinUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`
}

export const AHILYANAGAR_STOP_LOCATIONS: readonly StopLocationMeta[] = [
  {
    canonicalName: 'Office',
    city: 'Ahilyanagar',
    aliases: ['office', 'uday travels office', 'office bus stand', 'office savedi'],
    landmark: 'Shop No. 13, Santchaya Apartment, Opp. Kohinoor Mangal Karyalaya, Gulmohar Rd, Savedi',
    mapUrl: OFFICE_MAP_URL,
  },
  {
    canonicalName: 'Ekveera Chowk',
    city: 'Ahilyanagar',
    aliases: ['ekveera chowk', 'ekvira chowk'],
    landmark: 'Ekveera Chowk, Savedi, Ahilyanagar',
    mapUrl:
      'https://maps.google.com/?q=Ekveera+Chowk,+Savedi,+Ahilyanagar,+Maharashtra+414003&ftid=0x3bdcba8fed710d0d:0x47482ece308e4dfe',
  },
  {
    canonicalName: 'Yashoda Nagar',
    city: 'Ahilyanagar',
    aliases: ['yashoda nagar', 'yashodha nagar'],
    landmark: 'Near Yashodanagar Mitra Mandal, Savedi, Ahilyanagar',
    mapUrl:
      'https://maps.google.com/?q=4PGR+X7V+YASHODANAGAR+MITRA+MANDAL,+Yashoda+Nagar,+Ahilyanagar,+Maharashtra+414003&ftid=0x3bdcbb004bfd18c7:0xe1de1780035c82b9',
    lat: 19.1274375,
    lng: 74.7406875,
  },
  {
    canonicalName: 'HDFC Bank',
    city: 'Ahilyanagar',
    aliases: ['hdfc bank'],
    landmark: 'Near HDFC Bank Branch, Pipeline Road, Savedi',
    mapUrl: pinUrl(19.1278978, 74.7392382),
    lat: 19.1278978,
    lng: 74.7392382,
  },
  {
    canonicalName: 'Wani Nagar',
    city: 'Ahilyanagar',
    aliases: ['wani nagar', 'vaani nagar'],
    landmark: 'Wani Nagar Corner, Savedi, Ahilyanagar',
    mapUrl: pinUrl(19.1284518, 74.7374167),
    lat: 19.1284518,
    lng: 74.7374167,
  },
  {
    canonicalName: 'Petrol Pump',
    city: 'Ahilyanagar',
    aliases: ['petrol pump'],
    landmark: 'Petrol Pump Stop, Savedi, Ahilyanagar',
    mapUrl: pinUrl(19.1291623, 74.7348578),
    lat: 19.1291623,
    lng: 74.7348578,
  },
  {
    canonicalName: 'Bhistbagh',
    city: 'Ahilyanagar',
    aliases: ['bhistbagh', 'bhistabgh', 'bhistbagh chowk', 'bhistbag chowk', 'bhistbag'],
    landmark: 'Bhistbagh Chowk, Pipeline Road, Ahilyanagar',
    mapUrl: pinUrl(19.1298351, 74.7322812),
    lat: 19.1298351,
    lng: 74.7322812,
  },
  {
    canonicalName: 'Balaji Kaman',
    city: 'Ahilyanagar',
    aliases: ['balaji kaman'],
    landmark: 'Balaji Kaman, Savedi, Ahilyanagar',
    mapUrl: pinUrl(19.1275836, 74.732643),
    lat: 19.1275836,
    lng: 74.732643,
  },
  {
    canonicalName: 'Sonanagar',
    city: 'Ahilyanagar',
    aliases: ['sonanagar', 'sona nagar', 'sona nagar chowk', 'sonanagar chowk'],
    landmark: 'Sonanagar Chowk, Savedi, Ahilyanagar',
    mapUrl: pinUrl(19.1255052, 74.7331711),
    lat: 19.1255052,
    lng: 74.7331711,
  },
  {
    canonicalName: 'Professor Chowk',
    city: 'Ahilyanagar',
    aliases: ['professor chowk'],
    landmark: 'Professor Chowk, Savedi Road, Ahilyanagar',
    mapUrl: pinUrl(19.1186505, 74.7352159),
    lat: 19.1186505,
    lng: 74.7352159,
  },
  {
    canonicalName: 'Premdan Chowk',
    city: 'Ahilyanagar',
    aliases: ['premdan chowk'],
    landmark: 'Premdan Chowk, Savedi Road, Ahilyanagar',
    mapUrl: pinUrl(19.1170846, 74.7294066),
    lat: 19.1170846,
    lng: 74.7294066,
  },
  {
    canonicalName: 'Zopadi Canteen',
    city: 'Ahilyanagar',
    aliases: ['zopadi canteen'],
    landmark: 'Zopadi Canteen Chowk, Ahilyanagar',
    mapUrl: pinUrl(19.1140238, 74.7302595),
    lat: 19.1140238,
    lng: 74.7302595,
  },
  {
    canonicalName: 'Sarda College',
    city: 'Ahilyanagar',
    aliases: ['sarda college'],
    landmark: 'Sarda College Road, Ahilyanagar',
    mapUrl: pinUrl(19.1092396, 74.7337632),
    lat: 19.1092396,
    lng: 74.7337632,
  },
  {
    canonicalName: 'Delhi Gate',
    city: 'Ahilyanagar',
    aliases: ['delhi gate', 'delhigate'],
    landmark: 'Delhi Gate Circle, Ahilyanagar',
    mapUrl: pinUrl(19.0978305, 74.7321444),
    lat: 19.0978305,
    lng: 74.7321444,
  },
  {
    canonicalName: 'Nepti Naka Chowk',
    city: 'Ahilyanagar',
    aliases: ['nepti naka chowk', 'nepti naka'],
    landmark: 'Nepti Naka Chowk, Nagar Highway Corner',
    mapUrl: pinUrl(19.0955706, 74.7299474),
    lat: 19.0955706,
    lng: 74.7299474,
  },
  {
    canonicalName: 'Swastik Chowk',
    city: 'Ahilyanagar',
    aliases: ['swastik chowk'],
    landmark: 'Swastik Chowk, Maliwada / Old Bus Stand Approach',
    mapUrl: pinUrl(19.0835792, 74.7334289),
    lat: 19.0835792,
    lng: 74.7334289,
  },
  {
    canonicalName: 'Vinayak Nagar',
    city: 'Ahilyanagar',
    aliases: ['vinayak nagar'],
    landmark: 'Vinayak Nagar Stop, Nagar-Pune Road',
    mapUrl: pinUrl(19.0758603, 74.7304925),
    lat: 19.0758603,
    lng: 74.7304925,
  },
  {
    canonicalName: 'Kinetic Chowk',
    city: 'Ahilyanagar',
    aliases: ['kinetic chowk'],
    landmark: 'Kinetic Chowk, Nagar-Pune Highway',
    mapUrl: pinUrl(19.0739708, 74.7257702),
    lat: 19.0739708,
    lng: 74.7257702,
  },
  {
    canonicalName: 'Rangoli Hotel',
    city: 'Ahilyanagar',
    aliases: ['rangoli hotel'],
    landmark: 'Rangoli Hotel Stop, Nagar-Pune Highway',
    mapUrl: pinUrl(19.0668046, 74.7120601),
    lat: 19.0668046,
    lng: 74.7120601,
  },
  {
    canonicalName: 'Ambika Nagar Stop',
    city: 'Ahilyanagar',
    aliases: ['ambika nagar stop', 'ambika nagar'],
    landmark: 'Ambika Nagar Stop, Kedgaon / Nagar-Pune Highway',
    mapUrl: pinUrl(19.0622041, 74.706126),
    lat: 19.0622041,
    lng: 74.706126,
  },
] as const

export const PUNE_STOP_LOCATIONS: readonly StopLocationMeta[] = [
  {
    canonicalName: 'Wakadewadi',
    city: 'Pune',
    aliases: ['wakadewadi'],
    landmark: 'Wakadewadi Bus Stop • Old Mumbai-Pune Highway',
    mapUrl: pinUrl(18.5417241, 73.851536),
    lat: 18.5417241,
    lng: 73.851536,
  },
  {
    canonicalName: 'Sangamwadi',
    city: 'Pune',
    aliases: ['sangamwadi'],
    landmark: 'Sangamwadi Parking Area • Near Pune RTO',
    mapUrl: pinUrl(18.5386048, 73.8648498),
    lat: 18.5386048,
    lng: 73.8648498,
  },
  {
    canonicalName: 'Yerwada',
    city: 'Pune',
    aliases: ['yerwada'],
    landmark: 'Yerwada Chowk • Nagar Road, Pune',
    mapUrl: pinUrl(18.546488, 73.8901045),
    lat: 18.546488,
    lng: 73.8901045,
  },
  {
    canonicalName: 'Shastri Nagar',
    city: 'Pune',
    aliases: ['shastri nagar'],
    landmark: 'Shastri Nagar Chowk • Nagar Road, Pune',
    mapUrl: pinUrl(18.5529271, 73.8982735),
    lat: 18.5529271,
    lng: 73.8982735,
  },
  {
    canonicalName: 'Ramwadi',
    city: 'Pune',
    aliases: ['ramwadi', 'ramwadi naka'],
    landmark: 'Ramwadi • Near Metro Station, Nagar Road',
    mapUrl: pinUrl(18.5569657, 73.9081665),
    lat: 18.5569657,
    lng: 73.9081665,
  },
  {
    canonicalName: 'Four Points',
    city: 'Pune',
    aliases: ['four points', 'viman nagar'],
    landmark: 'Four Points Corner • Viman Nagar, Nagar Road',
    mapUrl: pinUrl(18.5619046, 73.9213026),
    lat: 18.5619046,
    lng: 73.9213026,
  },
  {
    canonicalName: 'Wadgaonsheri',
    city: 'Pune',
    aliases: ['wadgaonsheri'],
    landmark: 'Wadgaonsheri Phata • Nagar Road, Pune',
    mapUrl: pinUrl(18.5584167, 73.9105986),
    lat: 18.5584167,
    lng: 73.9105986,
  },
  {
    canonicalName: 'Chandan Nagar',
    city: 'Pune',
    aliases: ['chandan nagar'],
    landmark: 'Chandan Nagar Bus Stop • Nagar Road, Pune',
    mapUrl:
      'https://www.google.com/maps/search/?api=1&query=Chandan%20Nagar%20Bus%20Stop%2C%20Nagar%20Road%2C%20Pune%2C%20Maharashtra',
  },
  {
    canonicalName: 'Tata Guard Room',
    city: 'Pune',
    aliases: ['tata guard room'],
    landmark: 'Tata Guard Room • Nagar Road, Kharadi',
    mapUrl: pinUrl(18.5633517, 73.9320643),
    lat: 18.5633517,
    lng: 73.9320643,
  },
  {
    canonicalName: 'Kharadi Byepass',
    city: 'Pune',
    aliases: ['kharadi byepass', 'kharadi bye pass', 'kharadi bypass', 'kharadi'],
    landmark: 'Kharadi Byepass Chowk • Nagar Road, Pune',
    mapUrl: pinUrl(18.5626452, 73.9396714),
    lat: 18.5626452,
    lng: 73.9396714,
  },
  {
    canonicalName: 'Wagholi',
    city: 'Pune',
    aliases: ['wagholi'],
    landmark: 'Wagholi Bus Stop • Pune-Nagar Highway',
    mapUrl: pinUrl(18.5821251, 73.9875153),
    lat: 18.5821251,
    lng: 73.9875153,
  },
] as const

const ALL_STOP_LOCATIONS: readonly StopLocationMeta[] = [
  ...AHILYANAGAR_STOP_LOCATIONS,
  ...PUNE_STOP_LOCATIONS,
]

export function normalizeStopKey(name?: string | null): string {
  if (!name) return ''
  return name
    .replace(/[\s\u00A0]*[-—–·|:(\[]*[\s\u00A0]*\b\d{1,2}:\d{2}\b[\s\u00A0]*(?:am|pm)?[\s\u00A0]*[)\]]?/gi, '')
    .replace(/[\s\u00A0]*[-—–·|]+[\s\u00A0]*$/, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
}

export function resolveStopLocation(
  stopName?: string | null,
  cityHint?: string | null
): StopLocationMeta | null {
  const clean = normalizeStopKey(stopName)
  if (!clean) return null

  const cityLower = (cityHint || '').toLowerCase()
  const pool =
    cityLower.includes('pune')
      ? [...PUNE_STOP_LOCATIONS, ...AHILYANAGAR_STOP_LOCATIONS]
      : [...AHILYANAGAR_STOP_LOCATIONS, ...PUNE_STOP_LOCATIONS]

  // 1. Exact canonical or alias match
  for (const item of pool) {
    if (item.canonicalName.toLowerCase() === clean) return item
    if (item.aliases.some((a) => a === clean)) return item
  }

  // 2. Partial match
  for (const item of pool) {
    if (item.aliases.some((a) => clean.includes(a) || a.includes(clean))) {
      return item
    }
  }

  return null
}

export function getStopMapUrl(
  stopName?: string | null,
  cityHint?: string | null,
  explicitMapUrl?: string | null
): string {
  if (explicitMapUrl && /^https?:\/\//i.test(explicitMapUrl.trim())) {
    return explicitMapUrl.trim()
  }
  const resolved = resolveStopLocation(stopName, cityHint)
  if (resolved) {
    return resolved.mapUrl
  }
  const cleanName = normalizeStopKey(stopName) || 'Uday Travels'
  const queryText = cityHint ? `${cleanName}, ${cityHint}` : cleanName
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(queryText)}`
}

/**
 * Matches a stop name (including legacy spelling aliases) against an ordered list of canonical stop names.
 */
export function findStopSequenceIndex(
  stopName: string,
  orderedNames: readonly string[]
): number {
  const clean = normalizeStopKey(stopName)
  if (!clean) return -1

  const directExact = orderedNames.findIndex((n) => n.toLowerCase() === clean)
  if (directExact >= 0) return directExact

  const resolved = resolveStopLocation(clean)
  if (resolved) {
    const resolvedIdx = orderedNames.findIndex(
      (n) => n.toLowerCase() === resolved.canonicalName.toLowerCase()
    )
    if (resolvedIdx >= 0) return resolvedIdx
  }

  return orderedNames.findIndex(
    (n) => clean.includes(n.toLowerCase()) || n.toLowerCase().includes(clean)
  )
}
