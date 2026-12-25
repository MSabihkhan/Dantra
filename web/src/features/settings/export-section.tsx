import { DownloadSimpleIcon } from '@phosphor-icons/react'
import { EXPORT_URLS } from '@/api/admin'
import { Button } from '@/components/ui/button'
import { Note, Section } from './parts'

const FILES = [
  { title: 'Patients', about: 'Names, phones, addresses and medical alerts', url: EXPORT_URLS.patients },
  { title: 'Payments', about: 'Every payment and refund, with receipt numbers', url: EXPORT_URLS.payments },
]

export function ExportSection() {
  return (
    <Section title="Download data" about="Files open in Excel or Google Sheets.">
      <ul className="mb-4 divide-y rounded-lg border bg-card">
        {FILES.map(({ title, about, url }) => (
          <li key={title} className="flex flex-wrap items-center gap-3 px-4 py-4">
            <div className="min-w-48 flex-1">
              <p className="font-medium">{title}</p>
              <p className="text-sm text-muted-foreground">{about}</p>
            </div>
            <Button asChild variant="outline">
              <a href={url} download>
                <DownloadSimpleIcon />
                Download
                <span className="sr-only">{title}</span>
              </a>
            </Button>
          </li>
        ))}
      </ul>
      <Note>These files hold private patient details. Keep them on your own computer and delete copies you do not need.</Note>
    </Section>
  )
}
