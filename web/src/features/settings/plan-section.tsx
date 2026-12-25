import type { ReactNode } from 'react'
import { useMe } from '@/api/auth'
import { ContactLink } from '@/components/shared/contact-link'
import { formatDay } from '@/lib/datetime'
import { Section } from './parts'

const STATUS = {
  active: { label: 'Active', text: 'Everything works.', color: 'text-primary' },
  grace: { label: 'Ended, still working for a few days', text: 'Please renew soon. After that you can look, but not add or change.', color: 'text-warning' },
  read_only: { label: 'Ended', text: 'You can look at everything, but not add or change until you renew.', color: 'text-destructive' },
}

export function PlanSection() {
  const { clinic, subscription } = useMe()
  const status = STATUS[subscription.status]
  return (
    <Section title="Your plan">
      <dl className="divide-y rounded-lg border bg-card text-sm">
        <Row label="Clinic">{clinic.name}</Row>
        <Row label="Plan">
          <span className="capitalize">{subscription.tier}</span>
        </Row>
        <Row label="Status">
          <span className={status.color}>{status.label}</span>
          <span className="block font-normal text-muted-foreground">{status.text}</span>
        </Row>
        <Row label={subscription.tier === 'trial' ? 'Free until' : 'Paid until'}>{subscription.paid_until ? formatDay(subscription.paid_until) : 'No end date'}</Row>
      </dl>
      <p className="mt-4 text-sm text-muted-foreground">To renew or change your plan, write to <ContactLink />.</p>
    </Section>
  )
}

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="grid gap-1 px-4 py-3 min-[400px]:grid-cols-[8rem_1fr] min-[400px]:gap-4">
    <dt className="text-muted-foreground">{label}</dt>
    <dd className="font-medium">{children}</dd>
  </div>
)
