import { Compass, MapPin } from 'lucide-react'
import { StatusBadge } from '@/components/status-badge/StatusBadge'
import type { BookCopyWithShelf, Shelf } from '@/types/database'

interface SmartShelfMapProps {
  selectedCopy: BookCopyWithShelf | null
  shelves: Shelf[]
}

interface FloorZone {
  label: string
  x: number
  y: number
  width: number
  height: number
}

const FLOOR_ZONES: Record<string, FloorZone[]> = {
  'floor-1': [
    { label: 'LIT · HUMANITIES', x: 48, y: 36, width: 148, height: 170 },
    { label: 'GEN · REFERENCE', x: 208, y: 36, width: 124, height: 170 },
    { label: 'MAT · MATHEMATICS', x: 344, y: 36, width: 168, height: 170 },
  ],
  'floor-2': [
    { label: 'CS · COMPUTER SCIENCE', x: 48, y: 36, width: 290, height: 176 },
    { label: 'CLD · CLOUD SYSTEMS', x: 352, y: 36, width: 160, height: 176 },
  ],
}

export function SmartShelfMap({ selectedCopy, shelves }: SmartShelfMapProps) {
  const shelf = selectedCopy?.shelf ?? null
  const floorId = shelf?.map_floor_id ?? null
  const targetX = shelf?.map_x !== null && shelf?.map_x !== undefined ? Number(shelf.map_x) : null
  const targetY = shelf?.map_y !== null && shelf?.map_y !== undefined ? Number(shelf.map_y) : null

  const hasValidCoords =
    Boolean(shelf) &&
    Boolean(floorId) &&
    targetX !== null &&
    targetY !== null &&
    !Number.isNaN(targetX) &&
    !Number.isNaN(targetY)

  if (!selectedCopy) {
    return (
      <div className="rounded-md border border-[#E5E7EB] bg-[#FAF9F6] p-5 text-xs text-[#6B7280]">
        Select a physical copy to inspect its shelf route and floor plan location.
      </div>
    )
  }

  if (!shelf || !hasValidCoords || !floorId) {
    return (
      <div className="rounded-md border border-dashed border-[#D1D5DB] bg-[#FAF9F6] p-5">
        <div className="flex items-start gap-2.5">
          <MapPin
            className="mt-0.5 h-4 w-4 shrink-0 text-[#6B7280]"
            strokeWidth={1.75}
          />
          <div className="space-y-1">
            <p className="text-sm font-medium text-[#111827]">
              Location not configured
            </p>
            <p className="text-xs leading-relaxed text-[#6B7280]">
              {shelf
                ? `${shelf.site_name} → ${shelf.floor_label} → ${shelf.section_name} → Rack ${shelf.rack_code} → Shelf ${shelf.shelf_code} (floor plan coordinates not assigned yet).`
                : `Copy ${selectedCopy.accession_number} does not have an assigned shelf location yet. Ask at the circulation desk.`}
            </p>
          </div>
        </div>
      </div>
    )
  }

  const floorShelves = shelves.filter(
    (item) =>
      item.map_floor_id === floorId &&
      item.map_x !== null &&
      item.map_y !== null
  )
  const zones = FLOOR_ZONES[floorId] ?? []
  const aisleY = floorId === 'floor-1' ? 214 : 218
  const startX = 100
  const startY = 238

  return (
    <div className="space-y-4">
      {/* Step-by-step text directions (always visible on desktop and mobile) */}
      <div className="flex flex-col gap-2 rounded-md border border-[#E5E7EB] bg-[#FAF9F6] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5 text-xs text-[#111827]">
          <Compass
            className="mt-0.5 h-4 w-4 shrink-0 text-[#1E3A5F]"
            strokeWidth={1.75}
          />
          <div className="space-y-1">
            <p className="font-medium text-[#111827]">
              Directions for copy{' '}
              <span className="tabular-mono">{selectedCopy.accession_number}</span>
            </p>
            <p className="leading-relaxed text-[#374151]">
              Main Entrance &rarr; {shelf.floor_label} &rarr;{' '}
              {shelf.section_name} &rarr; Rack{' '}
              <span className="tabular-mono font-medium">{shelf.rack_code}</span>{' '}
              &rarr; Shelf{' '}
              <span className="tabular-mono font-medium">{shelf.shelf_code}</span>
            </p>
          </div>
        </div>
        <StatusBadge
          tone="reserved"
          label={shelf.display_label}
          mono
          className="self-start sm:self-center"
        />
      </div>

      {/* Architectural SVG Floor Plan */}
      <div className="overflow-hidden rounded-md border border-[#E5E7EB] bg-white p-3 sm:p-4">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-2 text-xs">
          <span className="font-medium text-[#111827]">
            {shelf.site_name} — {shelf.floor_label} Blueprint
          </span>
          <div className="flex items-center gap-4 text-[11px] text-[#6B7280]">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-xs border border-[#D1D5DB] bg-[#F3F4F6]" />
              Shelf rack
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-xs bg-[#1E3A5F]" />
              Target location
            </span>
          </div>
        </div>

        <svg
          viewBox="0 0 560 280"
          role="img"
          aria-label={`Architectural floor plan for ${shelf.floor_label} highlighting ${shelf.display_label}`}
          className="h-auto w-full"
        >
          {/* Blueprint paper surface */}
          <rect
            x="0"
            y="0"
            width="560"
            height="280"
            fill="#FFFFFF"
          />

          {/* Subtle architectural grid lines */}
          <g stroke="#F3F4F6" strokeWidth="1">
            <line x1="0" y1="70" x2="560" y2="70" />
            <line x1="0" y1="140" x2="560" y2="140" />
            <line x1="0" y1="210" x2="560" y2="210" />
            <line x1="140" y1="0" x2="140" y2="280" />
            <line x1="280" y1="0" x2="280" y2="280" />
            <line x1="420" y1="0" x2="420" y2="280" />
          </g>

          {/* Outer floor boundary */}
          <rect
            x="24"
            y="20"
            width="512"
            height="244"
            rx="4"
            fill="none"
            stroke="#E5E7EB"
            strokeWidth="1.5"
          />

          {/* Section / Wing enclosures */}
          {zones.map((zone) => (
            <g key={zone.label}>
              <rect
                x={zone.x}
                y={zone.y}
                width={zone.width}
                height={zone.height}
                rx="3"
                fill="#FAF9F6"
                stroke="#E5E7EB"
                strokeWidth="1.25"
              />
              <text
                x={zone.x + 10}
                y={zone.y + 18}
                fill="#6B7280"
                fontSize="9"
                fontFamily="JetBrains Mono, ui-monospace, monospace"
                fontWeight="600"
              >
                {zone.label}
              </text>
            </g>
          ))}

          {/* Entrance / Circulation / Study reference blocks */}
          {floorId === 'floor-1' ? (
            <g>
              <rect
                x="48"
                y="224"
                width="104"
                height="28"
                rx="3"
                fill="#F3F4F6"
                stroke="#E5E7EB"
              />
              <text
                x="100"
                y="242"
                textAnchor="middle"
                fill="#374151"
                fontSize="9"
                fontFamily="Inter, system-ui, sans-serif"
                fontWeight="600"
              >
                Main Entrance
              </text>
              <rect
                x="208"
                y="224"
                width="124"
                height="28"
                rx="3"
                fill="#F3F4F6"
                stroke="#E5E7EB"
              />
              <text
                x="270"
                y="242"
                textAnchor="middle"
                fill="#374151"
                fontSize="9"
                fontFamily="Inter, system-ui, sans-serif"
              >
                Circulation Desk
              </text>
            </g>
          ) : (
            <g>
              <rect
                x="48"
                y="224"
                width="104"
                height="28"
                rx="3"
                fill="#F3F4F6"
                stroke="#E5E7EB"
              />
              <text
                x="100"
                y="242"
                textAnchor="middle"
                fill="#374151"
                fontSize="9"
                fontFamily="Inter, system-ui, sans-serif"
                fontWeight="600"
              >
                Stairs &amp; Lift
              </text>
              <rect
                x="176"
                y="224"
                width="336"
                height="28"
                rx="3"
                fill="#F3F4F6"
                stroke="#E5E7EB"
              />
              <text
                x="344"
                y="242"
                textAnchor="middle"
                fill="#6B7280"
                fontSize="9"
                fontFamily="Inter, system-ui, sans-serif"
              >
                Quiet Study Tables
              </text>
            </g>
          )}

          {/* Orthogonal architectural walkway route to target shelf */}
          <polyline
            points={`${startX},${startY - 14} ${startX},${aisleY} ${targetX},${aisleY} ${targetX},${targetY! + 14}`}
            fill="none"
            stroke="#1E3A5F"
            strokeWidth="1.75"
            strokeDasharray="4 3"
          />
          <circle cx={startX} cy={startY - 14} r="3" fill="#1E3A5F" />

          {/* Persisted shelf racks for this floor */}
          {floorShelves.map((item) => {
            const x = Number(item.map_x)
            const y = Number(item.map_y)
            const isTarget = item.id === shelf.id
            const label = `${item.rack_code}·${item.shelf_code}`

            return (
              <g key={item.id}>
                {isTarget ? (
                  <rect
                    x={x - 42}
                    y={y - 18}
                    width="84"
                    height="36"
                    rx="4"
                    fill="none"
                    stroke="#1E3A5F"
                    strokeWidth="1.25"
                    strokeDasharray="3 2"
                  />
                ) : null}
                <rect
                  x={x - 37}
                  y={y - 13}
                  width="74"
                  height="26"
                  rx="3"
                  fill={isTarget ? '#1E3A5F' : '#F3F4F6'}
                  stroke={isTarget ? '#152943' : '#D1D5DB'}
                  strokeWidth="1.25"
                />
                <text
                  x={x}
                  y={y + 3}
                  textAnchor="middle"
                  fill={isTarget ? '#FFFFFF' : '#4B5563'}
                  fontSize="9.5"
                  fontFamily="JetBrains Mono, ui-monospace, monospace"
                  fontWeight={isTarget ? '600' : '500'}
                >
                  {label}
                </text>
              </g>
            )
          })}
        </svg>
      </div>
    </div>
  )
}
