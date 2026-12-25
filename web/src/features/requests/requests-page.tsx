import { CheckCircleIcon, WhatsappLogoIcon, XIcon } from '@phosphor-icons/react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { useMe } from '@/api/auth'
import { useChangeRequests } from '@/api/schedule'
import { PageHeader } from '@/components/shared/page-header'
import { EmptyState, QueryView } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { whatsAppLink } from '@/lib/phone'
import { RequestRow } from './request-row'
import { type Answer, answerMessage, answerTitle } from './request-text'

/** What patients asked for on their own page, waiting for a yes or no. */
export default function RequestsPage() {
  const requests = useChangeRequests()
  const [answer, setAnswer] = useState<Answer | null>(null)

  return (
    <div className="max-w-2xl">
      <PageHeader title="Change requests" subtitle="Patients asked for these on their page" backTo="/" />
      <AnimatePresence mode="wait" initial={false}>
        {answer && (
          <motion.div
            key={`${answer.visit.id}/${answer.kind}`}
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <AnsweredNotice answer={answer} onClose={() => setAnswer(null)} />
          </motion.div>
        )}
      </AnimatePresence>
      <QueryView
        query={requests}
        empty={<EmptyState icon={CheckCircleIcon} title="No requests waiting" text="New ones also show on the Today page." />}
      >
        {(rows) => (
          <ul className="-mx-4 divide-y overflow-hidden border-y bg-card md:mx-0 md:rounded-lg md:border">
            <AnimatePresence initial={false}>
              {rows.map((request) => (
                <motion.li key={request.id} exit={{ opacity: 0, x: 24 }} transition={{ duration: 0.18 }}>
                  <RequestRow request={request} onAnswered={setAnswer} onGone={() => void requests.refetch()} />
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
      </QueryView>
    </div>
  )
}

/** Patients are not told automatically yet, so the next step is one tap away. */
function AnsweredNotice({ answer, onClose }: { answer: Answer; onClose: () => void }) {
  const me = useMe()
  const box = useRef<HTMLDivElement>(null)
  // The answered request may be far down the list on a phone.
  useEffect(() => {
    void box.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [])
  return (
    <div ref={box} role="status" className="mb-5 scroll-mt-4 grid gap-3 rounded-lg bg-accent p-4 text-accent-foreground">
      <div className="flex items-start gap-2">
        <CheckCircleIcon weight="fill" className="mt-0.5 size-5 shrink-0" aria-hidden />
        <p className="flex-1 text-sm">
          <span className="block font-medium">{answerTitle(answer)}</span>
          The patient is not told automatically. Send a message now.
        </p>
        <Button variant="ghost" size="icon" className="-mt-2 -mr-2" aria-label="Close" onClick={onClose}>
          <XIcon />
        </Button>
      </div>
      <Button asChild variant="outline" className="text-foreground md:justify-self-start">
        <a href={whatsAppLink(answer.visit.phone, answerMessage(answer, me.clinic.name))} target="_blank" rel="noreferrer">
          <WhatsappLogoIcon />
          Tell {answer.visit.patient.split(' ')[0]} on WhatsApp
        </a>
      </Button>
    </div>
  )
}
