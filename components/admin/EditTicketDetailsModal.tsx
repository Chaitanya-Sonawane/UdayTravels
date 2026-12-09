'use client'

import React, { useState } from 'react'
import { Loader2, MapPin, Pencil, Phone, Save, UserRound, X } from 'lucide-react'
import { getApiAuthHeaders } from '@/lib/firebase/client'

export interface EditableTicketPayload {
  ticketNo: string
  contactMobile: string
  email?: string
  pickupName: string
  dropName?: string
  busNumber?: string
  passengers: Array<{
    seat: string
    name: string
    age: number
    gender: 'male' | 'female'
  }>
}

export function EditTicketDetailsModal({
  mode,
  ticket,
  onClose,
  onSaved,
}: {
  mode: 'admin' | 'user'
  ticket: EditableTicketPayload | null
  onClose: () => void
  onSaved: (updated: any) => void
}) {
  const [contactMobile, setContactMobile] = useState(
    ticket ? ticket.contactMobile.replace(/\D/g, '').slice(-10) : ''
  )
  const [email, setEmail] = useState(ticket?.email || '')
  const [pickupName, setPickupName] = useState(ticket?.pickupName || '')
  const [dropName, setDropName] = useState(ticket?.dropName || '')
  const [busNumber, setBusNumber] = useState(ticket?.busNumber || '')
  const [passengers, setPassengers] = useState(ticket?.passengers || [])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!ticket) return null

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!/^\d{10}$/.test(contactMobile)) {
      setError('Enter a valid 10-digit mobile number.')
      return
    }
    setSaving(true)
    setError(null)
    try {
      const endpoint =
        mode === 'admin'
          ? '/api/admin/tickets'
          : `/api/tickets/${encodeURIComponent(ticket.ticketNo)}${
              typeof window !== 'undefined' ? window.location.search : ''
            }`
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(mode === 'user' ? await getApiAuthHeaders() : {}),
      }

      const payload =
        mode === 'admin'
          ? {
              ticketNo: ticket.ticketNo,
              contactMobile,
              email: email.trim(),
              pickupName: pickupName.trim(),
              ...(dropName.trim() ? { dropName: dropName.trim() } : {}),
              ...(busNumber.trim() ? { busNumber: busNumber.trim() } : {}),
              passengers: passengers.map((p) => ({
                seat: p.seat,
                name: p.name.trim() || 'Passenger',
                age: Number(p.age) || 25,
                gender: p.gender,
              })),
            }
          : {
              contactMobile,
              email: email.trim(),
              pickupName: pickupName.trim(),
              passengers: passengers.map((p) => ({
                seat: p.seat,
                name: p.name.trim() || 'Passenger',
                age: Number(p.age) || 25,
              })),
            }

      const res = await fetch(endpoint, {
        method: 'PATCH',
        headers,
        credentials: 'include',
        body: JSON.stringify(payload),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || 'Unable to update ticket details')
      }
      onSaved(json.ticket)
      onClose()
    } catch (err: any) {
      setError(err?.message || 'Failed to save changes.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[150] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 font-jakarta"
      role="dialog"
      aria-modal="true"
      aria-label={`Edit ticket ${ticket.ticketNo}`}
    >
      <form
        onSubmit={handleSave}
        className="w-full max-w-lg bg-white rounded-3xl border border-gray-200 shadow-xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between bg-[#F8B018] text-[#0B0F19]">
          <div className="flex items-center gap-2">
            <Pencil size={15} />
            <strong className="text-sm font-black">
              Edit Details · {ticket.ticketNo}
            </strong>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-full hover:bg-black/10 cursor-pointer"
            aria-label="Close edit modal"
          >
            <X size={17} />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto text-xs">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="flex items-center gap-1 font-bold text-gray-700 mb-1">
                <Phone size={12} /> Contact Mobile (10 digits)
              </label>
              <input
                type="tel"
                maxLength={10}
                value={contactMobile}
                onChange={(e) =>
                  setContactMobile(e.target.value.replace(/\D/g, '').slice(0, 10))
                }
                className="w-full h-10 px-3 rounded-xl border border-gray-300 bg-gray-50 font-mono font-bold text-gray-950 focus:outline-none focus:border-[#F8B018]"
              />
            </div>

            <div>
              <label className="block font-bold text-gray-700 mb-1">Email (Optional)</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-gray-300 bg-gray-50 font-semibold text-gray-950 focus:outline-none focus:border-[#F8B018]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="flex items-center gap-1 font-bold text-gray-700 mb-1">
                <MapPin size={12} /> Pickup Stop
              </label>
              <input
                type="text"
                value={pickupName}
                onChange={(e) => setPickupName(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-gray-300 bg-gray-50 font-bold text-gray-950 focus:outline-none focus:border-[#F8B018]"
              />
            </div>

            {mode === 'admin' && (
              <div>
                <label className="block font-bold text-gray-700 mb-1">Drop Stop</label>
                <input
                  type="text"
                  value={dropName}
                  onChange={(e) => setDropName(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-gray-300 bg-gray-50 font-bold text-gray-950 focus:outline-none focus:border-[#F8B018]"
                />
              </div>
            )}
          </div>

          {mode === 'admin' && (
            <div>
              <label className="block font-bold text-gray-700 mb-1">Bus Number</label>
              <input
                type="text"
                value={busNumber}
                onChange={(e) => setBusNumber(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-gray-300 bg-gray-50 font-mono font-bold text-gray-950 focus:outline-none focus:border-[#F8B018]"
              />
            </div>
          )}

          {passengers.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-gray-100">
              <div className="flex items-center gap-1.5 font-extrabold text-gray-800">
                <UserRound size={12} /> Passenger Details
              </div>
              {passengers.map((p, idx) => (
                <div
                  key={p.seat}
                  className="grid grid-cols-12 gap-2 items-center bg-gray-50 p-2 rounded-xl border border-gray-200"
                >
                  <span className="col-span-2 px-2 py-1 rounded bg-amber-100 text-amber-950 font-mono font-black text-center">
                    {p.seat}
                  </span>
                  <input
                    type="text"
                    value={p.name}
                    onChange={(e) =>
                      setPassengers((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, name: e.target.value } : row))
                      )
                    }
                    className="col-span-6 h-9 px-2.5 rounded-lg border border-gray-300 bg-white font-bold text-gray-950"
                  />
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={p.age}
                    onChange={(e) =>
                      setPassengers((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, age: Number(e.target.value) || 25 } : row
                        )
                      )
                    }
                    className="col-span-2 h-9 px-2 rounded-lg border border-gray-300 bg-white font-mono font-bold text-center"
                  />
                  {mode === 'admin' ? (
                    <select
                      value={p.gender}
                      onChange={(e) =>
                        setPassengers((prev) =>
                          prev.map((row, i) =>
                            i === idx
                              ? { ...row, gender: e.target.value as 'male' | 'female' }
                              : row
                          )
                        )
                      }
                      className="col-span-2 h-9 px-1 rounded-lg border border-gray-300 bg-white font-bold text-[11px]"
                    >
                      <option value="male">M</option>
                      <option value="female">F</option>
                    </select>
                  ) : (
                    <span className="col-span-2 text-center font-bold text-gray-500 uppercase">
                      {p.gender === 'female' ? 'F' : 'M'}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-gray-100 bg-gray-50 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-gray-300 bg-white text-xs font-bold text-gray-700 hover:bg-gray-100 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-[#F8B018] hover:bg-[#e5a010] text-gray-950 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            {saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
            <span>Save Changes</span>
          </button>
        </div>
      </form>
    </div>
  )
}
