import { CopyIcon, LinkIcon, WhatsappLogoIcon } from '@phosphor-icons/react'
import { useState } from 'react'
import { toast } from 'sonner'
import { useMe } from '@/api/auth'
import { errorMessage } from '@/api/client'
import { type Patient, usePortalLink } from '@/api/patients'
import { ConfirmSheet } from '@/components/shared/confirm-sheet'
import { FormField } from '@/components/shared/form-field'
import { ResponsiveSheet } from '@/components/shared/responsive-sheet'
import { InlineError } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useReadOnly } from '@/hooks/use-read-only'
import { formatDay } from '@/lib/datetime'
import { whatsAppLink } from '@/lib/phone'

/** Makes the patient's private link, then lets staff copy it or open WhatsApp with it. */
export function PortalLinkButton({ patient }: { patient: Patient }) {
  const me = useMe()
  const readOnly = useReadOnly()
  const make = usePortalLink()
  const [open, setOpen] = useState(false)
  const [replacing, setReplacing] = useState(false)
  const link = make.data

  function start() {
    setOpen(true)
    make.mutate({ patient_id: patient.id })
  }
  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url)
      toast.success('Link copied')
    } catch {
      toast.error('Could not copy. Press and hold the link to copy it.')
    }
  }
  const message = (url: string) =>
    `Assalam o Alaikum ${patient.full_name.split(' ')[0]}, this is your private link for ${me.clinic.name}. You can see your visits and change them here: ${url}`

  return (
    <>
      <Button variant="outline" disabled={readOnly} onClick={start}>
        <LinkIcon />
        Send portal link
      </Button>
      <ResponsiveSheet
        open={open}
        onOpenChange={setOpen}
        title="Patient's private link"
        description="Opens their visits without a password. Send it only to this patient."
      >
        <div className="grid gap-4">
          {make.isPending && <Skeleton className="h-36" />}
          {make.isError && (
            <>
              <InlineError>{errorMessage(make.error)}</InlineError>
              <Button variant="outline" onClick={start}>
                Try again
              </Button>
            </>
          )}
          {link && (
            <>
              <FormField label="Link" hint={`Works until ${formatDay(link.expires_on)}.`}>
                {(field) => <Input {...field} readOnly value={link.url} onFocus={(e) => e.currentTarget.select()} />}
              </FormField>
              <div className="grid gap-2">
                {patient.contact_consent && (
                  <Button asChild size="lg">
                    <a href={whatsAppLink(patient.phone, message(link.url))} target="_blank" rel="noreferrer">
                      <WhatsappLogoIcon />
                      Send on WhatsApp
                    </a>
                  </Button>
                )}
                <Button size="lg" variant={patient.contact_consent ? 'outline' : 'default'} onClick={() => void copy(link.url)}>
                  <CopyIcon />
                  Copy link
                </Button>
                {!patient.contact_consent && (
                  <p className="text-sm text-muted-foreground">
                    This patient has not agreed to messages. Give them the link only if they ask for it.
                  </p>
                )}
              </div>
              <div className="border-t pt-4">
                <p className="text-sm text-muted-foreground">Sent to the wrong person, or the phone was lost?</p>
                <Button variant="link" className="px-0" onClick={() => setReplacing(true)}>
                  Replace link
                </Button>
              </div>
            </>
          )}
        </div>
        <ConfirmSheet
          open={replacing}
          onOpenChange={setReplacing}
          title="Replace this link?"
          description="Every link sent to this patient before stops working at once, even where it is open now. You get a new link to send."
          confirmLabel="Replace link"
          destructive
          onConfirm={async () => {
            await make.mutateAsync({ patient_id: patient.id, replace: true })
            toast.success('New link ready. The old one no longer works.')
          }}
        />
      </ResponsiveSheet>
    </>
  )
}
