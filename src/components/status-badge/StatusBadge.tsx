import { cn } from '@/lib/utils'

export type StatusTone =
  | 'available'
  | 'on_loan'
  | 'overdue'
  | 'reserved'
  | 'maintenance'

const TONE_CLASSES: Record<StatusTone, string> = {
  available: 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]',
  on_loan: 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]',
  overdue: 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]',
  reserved: 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1E40AF]',
  maintenance: 'border-[#D1D5DB] bg-[#F3F4F6] text-[#374151]',
}

interface StatusBadgeProps {
  tone: StatusTone
  label: string
  className?: string
  mono?: boolean
}

export function StatusBadge({
  tone,
  label,
  className,
  mono = false,
}: StatusBadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded border px-2 py-0.5 text-xs font-medium leading-tight',
        TONE_CLASSES[tone],
        mono && 'font-mono tabular-nums',
        className
      )}
    >
      {label}
    </span>
  )
}
