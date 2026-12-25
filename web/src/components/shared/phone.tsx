import { PhoneIcon, WhatsappLogoIcon } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { formatPhone, whatsAppLink } from '@/lib/phone'

interface PhoneProps {
  phone: string
  /** Who it is, for screen readers. */
  name: string
  /** Text already typed into WhatsApp. Staff still press send themselves. */
  message?: string
  /** icons: just the two buttons, for list rows. */
  variant?: 'full' | 'icons'
}

/** Tap to call, and WhatsApp. */
export function Phone({ phone, name, message, variant = 'full' }: PhoneProps) {
  const icons = variant === 'icons'
  return (
    <div className="flex items-center gap-2">
      <Button asChild variant="outline" size={icons ? 'icon' : 'default'} className={icons ? '' : 'flex-1'}>
        <a href={`tel:${phone}`} aria-label={`Call ${name}`}>
          <PhoneIcon />
          {!icons && <span className="tabular-nums">{formatPhone(phone)}</span>}
        </a>
      </Button>
      <Button asChild variant="outline" size={icons ? 'icon' : 'default'} className={icons ? '' : 'flex-1'}>
        <a href={whatsAppLink(phone, message)} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${name}`}>
          <WhatsappLogoIcon />
          {!icons && 'WhatsApp'}
        </a>
      </Button>
    </div>
  )
}
