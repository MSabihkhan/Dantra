import { CheckCircleIcon, WhatsappLogoIcon } from '@phosphor-icons/react'
import { Link } from 'react-router'
import { useMe } from '@/api/auth'
import { usePatient } from '@/api/patients'
import type { Visit } from '@/api/schedule'
import { BlurFade } from '@/components/ui/blur-fade'
import { Button } from '@/components/ui/button'
import { bookedMessage, visitReason } from '@/features/visits/visit-text'
import { dateOf, formatDayTime } from '@/lib/datetime'
import { whatsAppLink } from '@/lib/phone'

export function BookedView({ visit, onAgain }: { visit: Visit; onAgain: () => void }) {
  const me = useMe()
  const patient = usePatient(visit.patient_id)
  const isHere = visit.status === 'arrived'
  const message = bookedMessage({
    name: visit.patient,
    clinic: me.clinic.name,
    startsAt: visit.starts_at,
    dentist: visit.dentist,
  })
  return (
    <BlurFade className="mx-auto max-w-sm pt-8 md:pt-14">
      <div role="status">
        <CheckCircleIcon weight="fill" className="size-10 text-primary" aria-hidden />
        <h1 className="mt-3 text-xl font-semibold tracking-tight">{isHere ? 'Added and marked as arrived' : 'Booked'}</h1>
        <p className="mt-2 font-medium">{visit.patient}</p>
        <p>{formatDayTime(visit.starts_at)}</p>
        <p className="text-sm text-muted-foreground">
          {visit.dentist}, {visit.chair}
        </p>
        <p className="text-sm text-muted-foreground">{visitReason(visit)}</p>
      </div>
      <div className="mt-6 grid gap-2">
        {!isHere && patient.data?.contact_consent && (
          <Button asChild size="lg">
            <a href={whatsAppLink(visit.phone, message)} target="_blank" rel="noreferrer">
              <WhatsappLogoIcon />
              Send on WhatsApp
            </a>
          </Button>
        )}
        <Button asChild variant="outline" size="lg">
          <Link to={`/?day=${dateOf(visit.starts_at)}`}>See the schedule</Link>
        </Button>
        <Button variant="ghost" size="lg" onClick={onAgain}>
          Book another
        </Button>
      </div>
    </BlurFade>
  )
}
