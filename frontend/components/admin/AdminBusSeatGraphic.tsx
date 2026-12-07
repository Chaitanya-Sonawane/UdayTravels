'use client'

import React from 'react'

export interface AdminBusSeatGraphicProps {
  seatId: string
  status?: 'available' | 'selected' | 'booked' | 'female' | 'male' | 'blocked' | 'ladies'
  gender?: 'F' | 'M' | 'female' | 'male' | null
  isSelected?: boolean
  isOccupied?: boolean
  isBlocked?: boolean
  width?: number
  height?: number
  className?: string
  showSeatNumber?: boolean
}

export function AdminBusSeatGraphic({
  seatId,
  status = 'available',
  gender,
  isSelected,
  isOccupied,
  isBlocked,
  width = 38,
  height = 38,
  className = '',
  showSeatNumber = true,
}: AdminBusSeatGraphicProps) {
  const effectiveSelected = Boolean(isSelected || status === 'selected')
  const effectiveBlocked = Boolean(isBlocked || status === 'blocked')
  const isFemale =
    gender === 'F' ||
    gender === 'female' ||
    status === 'female' ||
    status === 'ladies'
  const isMale = gender === 'M' || gender === 'male' || status === 'male'
  const effectiveOccupied = Boolean(
    isOccupied ||
      status === 'booked' ||
      status === 'female' ||
      status === 'male' ||
      status === 'ladies'
  )

  let bodyFill = '#FFFFFF'
  let bodyStroke = '#5A6474'
  let bolsterFill: string | null = null
  let bolsterStroke = '#5A6474'
  let armFill = '#FFFFFF'
  let armStroke = '#5A6474'
  let textFill = '#1E293B'
  let subLabel = ''
  let subFill = '#475569'
  let extraClass = ''

  if (effectiveSelected) {
    bodyFill = '#F8B018'
    bodyStroke = '#0B0F19'
    bolsterStroke = '#B45309'
    armFill = '#F8B018'
    armStroke = '#0B0F19'
    textFill = '#0B0F19'
    extraClass = 'filter drop-shadow-[0_3px_8px_rgba(248,176,24,0.4)]'
  } else if (effectiveOccupied && isFemale) {
    bodyFill = '#FCE7F3'
    bodyStroke = '#5A6474'
    bolsterFill = '#E879F9'
    bolsterStroke = '#A855F7'
    armFill = '#E879F9'
    armStroke = '#A855F7'
    textFill = '#831843'
    subLabel = 'F'
    subFill = '#FFFFFF'
  } else if (effectiveOccupied) {
    bodyFill = '#D8DAE0'
    bodyStroke = '#5A6474'
    bolsterStroke = '#5A6474'
    armFill = '#D8DAE0'
    armStroke = '#5A6474'
    textFill = '#1E293B'
    if (isMale) {
      subLabel = 'M'
      subFill = '#475569'
    }
  } else if (effectiveBlocked) {
    bodyFill = '#FEF3C7'
    bodyStroke = '#D97706'
    bolsterStroke = '#D97706'
    armFill = '#FEF3C7'
    armStroke = '#D97706'
    textFill = '#92400E'
    subLabel = '✕'
    subFill = '#B45309'
    extraClass = 'opacity-55'
  }

  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 42 42"
      fill="none"
      className={`transition-all duration-150 ${extraClass} ${className}`.trim()}
      aria-hidden="true"
    >
      <g className="flow-seat-chassis">
        {bolsterFill ? (
          <>
            <path
              d="M10 5C10 3.89543 10.8954 3 12 3H30C31.1046 3 32 3.89543 32 5V29H10V5Z"
              fill={bodyFill}
              stroke={bodyStroke}
              strokeWidth="1.6"
            />
            <rect
              x="10"
              y="29"
              width="22"
              height="10"
              rx="1"
              fill={bolsterFill}
              stroke={bolsterStroke}
              strokeWidth="1.6"
            />
          </>
        ) : (
          <>
            <path
              d="M10 5C10 3.89543 10.8954 3 12 3H30C31.1046 3 32 3.89543 32 5V37C32 38.1046 31.1046 39 30 39H12C10.8954 39 10 38.1046 10 37V5Z"
              fill={bodyFill}
              stroke={bodyStroke}
              strokeWidth={effectiveSelected ? '1.8' : '1.6'}
            />
            <line
              x1="10"
              y1="29"
              x2="32"
              y2="29"
              stroke={bolsterStroke}
              strokeWidth={effectiveSelected ? '1.8' : '1.6'}
            />
          </>
        )}
        <rect
          x="5"
          y="14"
          width="5.5"
          height="24"
          rx="2"
          fill={armFill}
          stroke={armStroke}
          strokeWidth={effectiveSelected ? '1.8' : '1.6'}
        />
        <rect
          x="31.5"
          y="14"
          width="5.5"
          height="24"
          rx="2"
          fill={armFill}
          stroke={armStroke}
          strokeWidth={effectiveSelected ? '1.8' : '1.6'}
        />
        {effectiveSelected && <circle cx="21" cy="34.5" r="2.5" fill="#0B0F19" />}
      </g>

      {showSeatNumber && (
        <text
          x="21"
          y="17"
          textAnchor="middle"
          dominantBaseline="central"
          fontSize="9.5"
          fontFamily="ui-monospace, monospace"
          fontWeight="900"
          fill={textFill}
          className="flow-seat-label"
        >
          {seatId}
        </text>
      )}

      {subLabel && (
        <text
          x="21"
          y="34.5"
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={subLabel === '✕' ? '7' : '7.5'}
          fontFamily="ui-monospace, monospace"
          fontWeight="900"
          fill={subFill}
          className="flow-seat-subbadge"
        >
          {subLabel}
        </text>
      )}
    </svg>
  )
}
