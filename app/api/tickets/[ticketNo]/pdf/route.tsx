import { NextResponse } from 'next/server'
import { withApiGateway } from '@/lib/server/gateway'
import { canAccessTicket } from '@/lib/server/ticket-access'
import { isProductionRuntime } from '@/lib/server/env'
import { Document, Page, Text, View, StyleSheet, Image, Svg, Circle, Path, renderToBuffer } from '@react-pdf/renderer'
import QRCode from 'qrcode'
import { TicketsRepository } from '@/lib/data/tickets.repo'
import { getTicket } from '@/lib/mock-tickets'
import type { TicketDoc } from '@/lib/schemas/ticket.schema'
import type { Ticket as MockTicket } from '@/lib/mock-tickets'

const styles = StyleSheet.create({
  page: {
    paddingTop: 22,
    paddingBottom: 22,
    paddingHorizontal: 32,
    fontFamily: 'Helvetica',
    fontSize: 9,
    color: '#111827',
    backgroundColor: '#EFEFEF',
    alignItems: 'center',
  },
  ticketCard: {
    width: 390,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  topBar: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 11,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  brandTitle: {
    fontSize: 11,
    fontFamily: 'Helvetica-Bold',
    color: '#111827',
    letterSpacing: 0.8,
  },
  statusRow: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statusRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: '#111827',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  statusDotCancelled: {
    borderColor: '#DC2626',
  },
  statusCheck: {
    fontSize: 7.5,
    fontFamily: 'Helvetica-Bold',
    color: '#111827',
  },
  statusCheckCancelled: {
    fontSize: 7.5,
    fontFamily: 'Helvetica-Bold',
    color: '#DC2626',
  },
  statusTitle: {
    fontSize: 13.5,
    fontFamily: 'Helvetica-Bold',
    color: '#111827',
  },
  statusTitleCancelled: {
    fontSize: 13.5,
    fontFamily: 'Helvetica-Bold',
    color: '#DC2626',
  },
  cancelledPill: {
    backgroundColor: '#FEE2E2',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2.5,
  },
  cancelledPillText: {
    fontSize: 7,
    fontFamily: 'Helvetica-Bold',
    color: '#B91C1C',
  },
  pnrBanner: {
    backgroundColor: '#F8B018',
    paddingHorizontal: 20,
    paddingVertical: 13,
  },
  pnrBannerCancelled: {
    backgroundColor: '#DC2626',
    paddingHorizontal: 20,
    paddingVertical: 13,
  },
  pnrLabel: {
    fontSize: 7.5,
    fontFamily: 'Helvetica-Bold',
    color: '#FFFBEB',
    letterSpacing: 1.1,
  },
  pnrValue: {
    fontSize: 19,
    fontFamily: 'Helvetica-Bold',
    color: '#FFFFFF',
    letterSpacing: 1,
    marginTop: 3,
  },
  routeSection: {
    paddingHorizontal: 20,
    paddingVertical: 15,
    backgroundColor: '#FFFFFF',
  },
  routeHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  routeTitle: {
    fontSize: 15.5,
    fontFamily: 'Helvetica-Bold',
    color: '#0F172A',
  },
  busTypePill: {
    borderWidth: 1,
    borderColor: '#9CA3AF',
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  busTypePillText: {
    fontSize: 8,
    fontFamily: 'Helvetica-Bold',
    color: '#374151',
  },
  tripMeta: {
    fontSize: 8.5,
    color: '#6B7280',
    marginTop: 5,
  },
  busBox: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignSelf: 'flex-start',
  },
  busBoxValue: {
    fontSize: 9.5,
    fontFamily: 'Helvetica-Bold',
    color: '#111827',
    letterSpacing: 0.6,
  },
  busBoxLabel: {
    fontSize: 6.5,
    fontFamily: 'Helvetica-Bold',
    color: '#6B7280',
    letterSpacing: 0.8,
    marginTop: 2,
  },
  pointsBand: {
    backgroundColor: '#F3F4F6',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    flexDirection: 'row',
  },
  pointColLeft: {
    width: '50%',
    paddingHorizontal: 20,
    paddingVertical: 13,
    borderRightWidth: 1,
    borderRightColor: '#E5E7EB',
  },
  pointColRight: {
    width: '50%',
    paddingHorizontal: 20,
    paddingVertical: 13,
  },
  pointLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dotGreen: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#16A34A',
    marginRight: 5,
  },
  dotAmber: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#F59E0B',
    marginRight: 5,
  },
  pointLabelText: {
    fontSize: 7.5,
    fontFamily: 'Helvetica-Bold',
    color: '#6B7280',
    letterSpacing: 0.8,
  },
  pointName: {
    fontSize: 10.5,
    fontFamily: 'Helvetica-Bold',
    color: '#111827',
    marginTop: 4,
  },
  pointTime: {
    fontSize: 18,
    fontFamily: 'Helvetica-Bold',
    color: '#0F172A',
    marginTop: 3,
  },
  reportPill: {
    marginTop: 7,
    backgroundColor: '#FEF3C7',
    borderRadius: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    alignSelf: 'flex-start',
  },
  reportPillText: {
    fontSize: 7.5,
    fontFamily: 'Helvetica-Bold',
    color: '#78350F',
  },
  passengersSection: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 12,
    backgroundColor: '#FFFFFF',
  },
  passengersHeading: {
    fontSize: 8,
    fontFamily: 'Helvetica-Bold',
    color: '#374151',
    letterSpacing: 0.8,
    marginBottom: 8,
  },
  passengerCard: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 7,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  passengerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: '75%',
  },
  seatBox: {
    width: 34,
    borderWidth: 1,
    borderColor: '#9CA3AF',
    borderRadius: 6,
    paddingVertical: 3,
    alignItems: 'center',
    marginRight: 10,
  },
  seatBoxLabel: {
    fontSize: 6,
    fontFamily: 'Helvetica-Bold',
    color: '#6B7280',
  },
  seatBoxValue: {
    fontSize: 10,
    fontFamily: 'Helvetica-Bold',
    color: '#111827',
    marginTop: 1,
  },
  passengerNameText: {
    fontSize: 10,
    fontFamily: 'Helvetica-Bold',
    color: '#111827',
  },
  passengerAgeText: {
    fontSize: 8.5,
    color: '#6B7280',
  },
  genderPill: {
    backgroundColor: '#F3F4F6',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  genderPillText: {
    fontSize: 8,
    fontFamily: 'Helvetica-Bold',
    color: '#374151',
  },
  fareSection: {
    marginHorizontal: 20,
    borderTopWidth: 1,
    borderTopStyle: 'dashed',
    borderTopColor: '#D1D5DB',
    paddingVertical: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  fareLeft: {
    fontSize: 9.5,
    color: '#4B5563',
  },
  fareRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  fareTotal: {
    fontSize: 15,
    fontFamily: 'Helvetica-Bold',
    color: '#0F172A',
    marginRight: 7,
  },
  paidPill: {
    borderWidth: 1,
    borderColor: '#9CA3AF',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2.5,
  },
  paidPillText: {
    fontSize: 7.5,
    fontFamily: 'Helvetica-Bold',
    color: '#374151',
  },
  qrSection: {
    paddingTop: 6,
    paddingBottom: 18,
    alignItems: 'center',
  },
  qrImage: {
    width: 96,
    height: 96,
  },
  qrLabel: {
    fontSize: 8,
    fontFamily: 'Helvetica-Bold',
    color: '#374151',
    letterSpacing: 1,
    marginTop: 6,
  },
  footer: {
    width: 390,
    marginTop: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  footerText: {
    fontSize: 7.5,
    color: '#6B7280',
  },
  footerPhone: {
    fontSize: 7.5,
    fontFamily: 'Helvetica-Bold',
    color: '#B87000',
  },
})

function addMinutesHhMm(timeStr: string, minutesToAdd: number): string {
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i)
  if (!match) return timeStr
  let h = parseInt(match[1] || '0', 10)
  const m = parseInt(match[2] || '0', 10)
  const mer = match[3]?.toUpperCase()
  if (mer === 'PM' && h < 12) h += 12
  if (mer === 'AM' && h === 12) h = 0
  const total = (((h * 60 + m + minutesToAdd) % (24 * 60)) + 24 * 60) % (24 * 60)
  const nh = Math.floor(total / 60)
  const nm = total % 60
  return `${String(nh).padStart(2, '0')}:${String(nm).padStart(2, '0')}`
}

function formatTravelDate(dateStr?: string): string {
  if (!dateStr) return ''
  try {
    const d = new Date(`${dateStr.slice(0, 10)}T00:00:00`)
    return d.toLocaleDateString('en-IN', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })
  } catch {
    return dateStr
  }
}

function formatGenderBadge(gender?: string): string {
  const g = String(gender || '').trim().toLowerCase()
  if (g === 'female' || g === 'f') return 'F Female'
  if (g === 'male' || g === 'm') return 'M Male'
  if (!g) return 'Passenger'
  return `${g.charAt(0).toUpperCase()} ${g.charAt(0).toUpperCase()}${g.slice(1)}`
}

interface NormalizedTicket {
  ticketNo: string
  status: string
  route: { from: string; to: string }
  travelDate: string
  busName: string
  busNumber: string
  seatLayout: string
  pickup: { name: string; time: string }
  drop: { name: string; time: string }
  passengers: Array<{
    seat: string
    title?: string
    name: string
    age: number
    gender: string
  }>
  fare: {
    perSeat: number
    seats: number
    total: number
  }
  qrToken: string
}

function normalizeTicketData(ticketDoc: TicketDoc | MockTicket | any): NormalizedTicket {
  const perSeatRupees =
    ticketDoc.fare?.perSeatPaise !== undefined
      ? ticketDoc.fare.perSeatPaise / 100
      : ticketDoc.fare?.perSeat || 200

  const totalRupees =
    ticketDoc.fare?.totalPaise !== undefined
      ? ticketDoc.fare.totalPaise / 100
      : ticketDoc.fare?.total || perSeatRupees * (ticketDoc.passengers?.length || 1)

  const s = String(ticketDoc.status || '').trim().toUpperCase()
  const isCancelled = s === 'CANCELLED' || s === 'CANCELED' || Boolean(ticketDoc.cancelledAt)

  return {
    ticketNo: ticketDoc.ticketNo,
    status: isCancelled ? 'CANCELLED' : ticketDoc.status || 'CONFIRMED',
    route: {
      from: ticketDoc.route?.from || 'Ahilyanagar',
      to: ticketDoc.route?.to || 'Pune',
    },
    travelDate: ticketDoc.travelDate || '2026-11-25',
    busName: ticketDoc.busName || 'Uday Express',
    busNumber: ticketDoc.busNumber || 'MH 16 DP 4951',
    seatLayout: ticketDoc.busType || ticketDoc.seatLayout || '3+2 Seater',
    pickup: {
      name: ticketDoc.pickup?.name || 'Ekvira Chowk',
      time: ticketDoc.pickup?.time || '06:30',
    },
    drop: {
      name: ticketDoc.drop?.name || 'Four Points',
      time: ticketDoc.drop?.time || '09:30',
    },
    passengers:
      ticketDoc.passengers && ticketDoc.passengers.length > 0
        ? ticketDoc.passengers.map((p: any) => ({
            seat: p.seat,
            title: p.title || '',
            name: p.name,
            age: p.age || 21,
            gender: p.gender || 'male',
          }))
        : [
            {
              seat: 'A3',
              title: 'Mr.',
              name: 'Chaitanya Ram Sonawane',
              age: 21,
              gender: 'male',
            },
          ],
    fare: {
      perSeat: perSeatRupees,
      seats: ticketDoc.fare?.seats || ticketDoc.passengers?.length || 1,
      total: totalRupees,
    },
    qrToken: ticketDoc.qrToken || ticketDoc.ticketNo,
  }
}

export const GET = withApiGateway<unknown, unknown, { ticketNo: string }>(
  {
    name: 'tickets.pdf',
    auth: 'PUBLIC_SCOPED',
    rateLimit: { bucket: 'tickets_pdf', max: 20, windowMs: 5 * 60_000, keyBy: 'ip' },
  },
  async ({ req, ctx }) => {
    const { ticketNo } = ctx.params
    if (!ticketNo) {
      return NextResponse.json({ error: 'Ticket number is required' }, { status: 400 })
    }

    let rawTicket: any = null
    let isMockFixture = false
    try {
      rawTicket = await TicketsRepository.getTicket(ticketNo)
    } catch (err) {
      console.warn(`[Ticket PDF] TicketsRepository lookup failed for ${ticketNo}:`, err)
    }

    if (!rawTicket && !isProductionRuntime()) {
      const mock = getTicket(ticketNo)
      if (mock) {
        rawTicket = mock
        isMockFixture = true
      }
    }

    if (!rawTicket) {
      return NextResponse.json({ error: 'Ticket not found' }, { status: 404 })
    }

    const access = await canAccessTicket(req, rawTicket, { allowDevMockFixture: isMockFixture })
    if (!access.allowed) {
      return NextResponse.json(
        { error: 'Unauthorized: sign in or verify booking mobile/token to download PDF' },
        { status: 403 }
      )
    }

    const ticket = normalizeTicketData(rawTicket)
    const isCancelled = ticket.status === 'CANCELLED'
    const pickupHhMm = addMinutesHhMm(ticket.pickup.time, 0)
    const dropHhMm = addMinutesHhMm(ticket.drop.time, 0)
    const reportByHhMm = addMinutesHhMm(pickupHhMm, -15)

    const qrDataUrl = await QRCode.toDataURL(ticket.qrToken, {
      margin: 1,
      width: 250,
      color: {
        dark: '#111827',
        light: '#FFFFFF',
      },
    })

    const pdf = await renderToBuffer(
      <Document title={`Uday Travels - ${ticket.ticketNo}`}>
        <Page size="A4" style={styles.page}>
          <View style={styles.ticketCard}>
            {/* Top Bar */}
            <View style={styles.topBar}>
              <Text style={styles.brandTitle}>UDAY TRAVELS</Text>
              {isCancelled && (
                <View style={styles.cancelledPill}>
                  <Text style={styles.cancelledPillText}>CANCELLED</Text>
                </View>
              )}
            </View>

            {/* Status */}
            <View style={styles.statusRow}>
              <View style={styles.statusRowLeft}>
                <Svg width="15" height="15" viewBox="0 0 24 24" style={{ marginRight: 7 }}>
                  <Circle
                    cx="12"
                    cy="12"
                    r="10"
                    stroke={isCancelled ? '#DC2626' : '#111827'}
                    strokeWidth="2"
                    fill="none"
                  />
                  {isCancelled ? (
                    <Path
                      d="M15 9l-6 6M9 9l6 6"
                      stroke="#DC2626"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  ) : (
                    <Path
                      d="M8.5 12.5l2.5 2.5 5-5"
                      stroke="#111827"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      fill="none"
                    />
                  )}
                </Svg>
                <Text style={isCancelled ? styles.statusTitleCancelled : styles.statusTitle}>
                  {isCancelled ? 'Booking cancelled' : 'Booking confirmed'}
                </Text>
              </View>
            </View>

            {/* Amber PNR Banner */}
            <View style={isCancelled ? styles.pnrBannerCancelled : styles.pnrBanner}>
              <Text style={styles.pnrLabel}>TICKET NO. (PNR)</Text>
              <Text style={styles.pnrValue}>{ticket.ticketNo}</Text>
            </View>

            {/* Route & Bus Meta */}
            <View style={styles.routeSection}>
              <View style={styles.routeHeaderRow}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Text style={styles.routeTitle}>{ticket.route.from}</Text>
                  <Svg width="14" height="14" viewBox="0 0 24 24" style={{ marginHorizontal: 5 }}>
                    <Path
                      d="M5 12h14M13 6l6 6-6 6"
                      stroke="#0F172A"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      fill="none"
                    />
                  </Svg>
                  <Text style={styles.routeTitle}>{ticket.route.to}</Text>
                </View>
                <View style={styles.busTypePill}>
                  <Text style={styles.busTypePillText}>{ticket.seatLayout}</Text>
                </View>
              </View>
              <Text style={styles.tripMeta}>
                {formatTravelDate(ticket.travelDate)}  ·  {ticket.busName}
              </Text>
              <View style={styles.busBox}>
                <Text style={styles.busBoxValue}>{ticket.busNumber}</Text>
                <Text style={styles.busBoxLabel}>BUS NUMBER</Text>
              </View>
            </View>

            {/* Pickup & Drop Points Band */}
            <View style={styles.pointsBand}>
              <View style={styles.pointColLeft}>
                <View style={styles.pointLabelRow}>
                  <View style={styles.dotGreen} />
                  <Text style={styles.pointLabelText}>PICKUP POINT</Text>
                </View>
                <Text style={styles.pointName}>{ticket.pickup.name}</Text>
                <Text style={styles.pointTime}>{pickupHhMm}</Text>
                <View style={styles.reportPill}>
                  <Text style={styles.reportPillText}>Be at the stop by {reportByHhMm}</Text>
                </View>
              </View>

              <View style={styles.pointColRight}>
                <View style={styles.pointLabelRow}>
                  <View style={styles.dotAmber} />
                  <Text style={styles.pointLabelText}>DROP POINT</Text>
                </View>
                <Text style={styles.pointName}>{ticket.drop.name}</Text>
                <Text style={styles.pointTime}>{dropHhMm}</Text>
              </View>
            </View>

            {/* Passenger Details */}
            <View style={styles.passengersSection}>
              <Text style={styles.passengersHeading}>
                PASSENGER DETAILS ({ticket.passengers.length})
              </Text>
              {ticket.passengers.map((p, idx) => (
                <View style={styles.passengerCard} key={p.seat || idx}>
                  <View style={styles.passengerLeft}>
                    <View style={styles.seatBox}>
                      <Text style={styles.seatBoxLabel}>SEAT</Text>
                      <Text style={styles.seatBoxValue}>{p.seat}</Text>
                    </View>
                    <Text style={styles.passengerNameText}>
                      {p.title ? `${p.title} ` : ''}
                      {p.name}{' '}
                      <Text style={styles.passengerAgeText}>({p.age} yrs)</Text>
                    </Text>
                  </View>
                  <View style={styles.genderPill}>
                    <Text style={styles.genderPillText}>{formatGenderBadge(p.gender)}</Text>
                  </View>
                </View>
              ))}
            </View>

            {/* Fare Summary Row */}
            <View style={styles.fareSection}>
              <Text style={styles.fareLeft}>
                Fare ({ticket.fare.seats} {ticket.fare.seats === 1 ? 'seat' : 'seats'} × Rs {ticket.fare.perSeat})
              </Text>
              <View style={styles.fareRight}>
                <Text style={styles.fareTotal}>Rs {ticket.fare.total}</Text>
                <View style={styles.paidPill}>
                  <Text style={styles.paidPillText}>{isCancelled ? 'CANCELLED' : 'PAID'}</Text>
                </View>
              </View>
            </View>

            {/* Bottom QR Code */}
            <View style={styles.qrSection}>
              <Image src={qrDataUrl} style={styles.qrImage} />
              <Text style={styles.qrLabel}>SCAN FOR BOARDING</Text>
            </View>
          </View>

          <View style={styles.footer}>
            <Text style={styles.footerText}>
              Help: <Text style={styles.footerPhone}>+91 98900 66580</Text> · care@udaytravel.in
            </Text>
            <Text style={styles.footerText}>Uday Travels · Travel with confidence</Text>
          </View>
        </Page>
      </Document>
    )

    return new NextResponse(pdf as BodyInit, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename=UdayTravels-${ticket.ticketNo}.pdf`,
        'Cache-Control': 'private, no-store',
      },
    })
  }
)
