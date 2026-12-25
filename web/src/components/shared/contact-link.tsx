import { CONTACT_EMAIL } from '@/lib/contact'

export const ContactLink = () => (
  <a href={`mailto:${CONTACT_EMAIL}`} className="font-medium text-primary underline-offset-4 wrap-anywhere hover:underline">
    {CONTACT_EMAIL}
  </a>
)
