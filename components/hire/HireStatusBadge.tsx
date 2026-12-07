import React from 'react'
import type { HireStatus } from '@/lib/hire/schema'

const STATUS_STYLE_MAP: Record<HireStatus, { label: string; className: string }> = {
  requested: {
    label: 'Requested',
    className: 'bg-amber-100 text-amber-900 border-amber-300',
  },
  quoted: {
    label: 'Quoted',
    className: 'bg-blue-100 text-blue-900 border-blue-300',
  },
  confirmed: {
    label: 'Confirmed',
    className: 'bg-indigo-100 text-indigo-900 border-indigo-300',
  },
  assigned: {
    label: 'Assigned',
    className: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  },
  completed: {
    label: 'Completed',
    className: 'bg-slate-200 text-slate-900 border-slate-300',
  },
  rejected: {
    label: 'Rejected',
    className: 'bg-rose-100 text-rose-900 border-rose-300',
  },
  cancelled: {
    label: 'Cancelled',
    className: 'bg-red-100 text-red-900 border-red-300',
  },
}

export default function HireStatusBadge({ status }: { status: HireStatus }) {
  const cfg = STATUS_STYLE_MAP[status] || STATUS_STYLE_MAP.requested
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-extrabold uppercase tracking-wider border ${cfg.className}`}
    >
      {cfg.label}
    </span>
  )
}
