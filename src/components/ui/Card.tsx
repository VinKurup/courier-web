interface Props {
  padding?: 'sm' | 'md' | 'lg'
  className?: string
  children: React.ReactNode
}

const PADDING: Record<NonNullable<Props['padding']>, string> = {
  sm: 'p-4',
  md: 'p-6',
  lg: 'p-8',
}

export function Card({ padding = 'md', className = '', children }: Props) {
  return (
    <div
      className={`rounded-xl border border-[var(--color-border)]/70 bg-white ${PADDING[padding]} ${className}`}
    >
      {children}
    </div>
  )
}
