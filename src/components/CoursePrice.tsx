import { useCourseData } from '../context/CourseDataContext'

/** Renders a course price without flashing hardcoded defaults while /api/prices loads. */
const CoursePrice = ({
  amount,
  className = '',
  suffix = '',
}: {
  amount: number
  className?: string
  /** e.g. " €" — kept outside the pulse placeholder so layout stays stable */
  suffix?: string
}) => {
  const { pricesReady } = useCourseData()

  if (!pricesReady) {
    return (
      <span className={`inline-flex items-baseline gap-0.5 ${className}`} aria-hidden>
        <span className="inline-block min-w-[4ch] h-[0.85em] rounded bg-gray-200/80 animate-pulse align-middle" />
        {suffix ? <span className="invisible">{suffix}</span> : null}
      </span>
    )
  }

  return (
    <span className={className}>
      {amount}
      {suffix}
    </span>
  )
}

export default CoursePrice
