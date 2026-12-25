import { ArrowSquareOutIcon, CameraIcon, FileTextIcon, ImagesIcon, UploadSimpleIcon } from '@phosphor-icons/react'
import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { ApiError, errorMessage } from '@/api/client'
import { type FileKind, fileUrl, type PatientFile, usePatientFiles, useUploadFile } from '@/api/patients'
import { Segmented } from '@/components/shared/choices'
import { FormField } from '@/components/shared/form-field'
import { ResponsiveSheet } from '@/components/shared/responsive-sheet'
import { EmptyState, InlineError, QueryView } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useReadOnly } from '@/hooks/use-read-only'
import { formatDayNear } from '@/lib/datetime'

const KINDS: Record<FileKind, string> = { xray: 'X-ray', photo: 'Photo', document: 'Document' }
const MAX_BYTES = 10 * 1024 * 1024
/** Naming the exact types also makes an iPhone send JPG instead of HEIC. */
const IMAGES = 'image/jpeg,image/png,image/webp'
const GRID = 'grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5'

interface Chosen {
  file: File
  /** Address of the image on this device. Null for a PDF. */
  preview: string | null
}

export function FilesTab({ patientId }: { patientId: number }) {
  const readOnly = useReadOnly()
  const query = usePatientFiles(patientId)
  const camera = useRef<HTMLInputElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const [chosen, setChosen] = useState<Chosen | null>(null)
  const [viewing, setViewing] = useState<PatientFile | null>(null)

  function choose(input: HTMLInputElement) {
    const file = input.files?.[0]
    input.value = '' // so the same file can be chosen again
    if (!file) return
    if (file.size > MAX_BYTES) toast.error('This file is larger than 10 MB. Choose a smaller one.')
    else setChosen({ file, preview: file.type === 'application/pdf' ? null : URL.createObjectURL(file) })
  }
  function finish() {
    if (chosen?.preview) URL.revokeObjectURL(chosen.preview)
    setChosen(null)
  }

  return (
    <>
      <div className="mb-4 grid grid-cols-2 gap-2 md:flex md:justify-end">
        <Button variant="outline" className="md:hidden" disabled={readOnly} onClick={() => camera.current?.click()}>
          <CameraIcon />
          Take photo
        </Button>
        <Button variant="outline" className="max-md:min-w-0" disabled={readOnly} onClick={() => picker.current?.click()}>
          <UploadSimpleIcon />
          Add a file
        </Button>
        <input ref={camera} type="file" accept={IMAGES} capture="environment" hidden aria-label="Take photo" onChange={(e) => choose(e.target)} />
        <input
          ref={picker}
          type="file"
          accept={`${IMAGES},application/pdf`}
          hidden
          aria-label="Add a file"
          onChange={(e) => choose(e.target)}
        />
      </div>

      <QueryView
        query={query}
        skeleton={
          <div role="status" aria-label="Loading" className={GRID}>
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="aspect-square" />
            ))}
          </div>
        }
        empty={<EmptyState icon={ImagesIcon} title="No files yet" text="Add X-rays, photos and papers here. JPG, PNG, WebP or PDF, up to 10 MB." />}
      >
        {(files) => (
          <ul className={GRID}>
            {files.map((file) => (
              <li key={file.id}>
                <FileTile file={file} onView={() => setViewing(file)} />
              </li>
            ))}
          </ul>
        )}
      </QueryView>

      {chosen && <UploadSheet {...chosen} patientId={patientId} onClose={finish} />}
      {viewing && (
        <ResponsiveSheet
          open
          onOpenChange={(open) => !open && setViewing(null)}
          title={KINDS[viewing.kind]}
          description={[formatDayNear(viewing.uploaded_at), viewing.note].filter(Boolean).join('. ')}
          footer={
            <Button asChild variant="outline">
              <a href={fileUrl(viewing.id)} target="_blank" rel="noreferrer">
                <ArrowSquareOutIcon />
                Open full size
              </a>
            </Button>
          }
        >
          <img src={fileUrl(viewing.id)} alt={viewing.note ?? KINDS[viewing.kind]} className="mx-auto max-h-[62dvh] rounded-lg object-contain" />
        </ResponsiveSheet>
      )}
    </>
  )
}

const TILE =
  'group block w-full rounded-lg text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 transition-transform active:scale-[0.98]'

/** The list does not say what type a file is. If it is not an image, it is a PDF and opens in a new tab. */
function FileTile({ file, onView }: { file: PatientFile; onView: () => void }) {
  const [isImage, setIsImage] = useState(true)
  const caption = (
    <span className="mt-1.5 block px-0.5 text-sm">
      <span className="font-medium">{KINDS[file.kind]}</span>
      <span className="ml-2 text-muted-foreground">{formatDayNear(file.uploaded_at)}</span>
      {file.note && <span className="block truncate text-muted-foreground">{file.note}</span>}
    </span>
  )
  if (!isImage) {
    return (
      <a href={fileUrl(file.id)} target="_blank" rel="noreferrer" className={TILE}>
        <span className="flex aspect-square flex-col items-center justify-center gap-2 rounded-lg border bg-card text-sm text-muted-foreground transition-colors group-hover:border-ring">
          <FileTextIcon className="size-9" aria-hidden />
          Open PDF
        </span>
        {caption}
      </a>
    )
  }
  return (
    <button type="button" onClick={onView} className={TILE}>
      <img
        src={fileUrl(file.id)}
        alt=""
        loading="lazy"
        onError={() => setIsImage(false)}
        className="aspect-square w-full rounded-lg border bg-muted object-cover transition-colors group-hover:border-ring"
      />
      {caption}
    </button>
  )
}

function UploadSheet({ file, preview, patientId, onClose }: Chosen & { patientId: number; onClose: () => void }) {
  const upload = useUploadFile()
  const [kind, setKind] = useState<FileKind>(preview ? 'photo' : 'document')
  const [note, setNote] = useState('')
  const [problem, setProblem] = useState('')

  async function save() {
    setProblem('')
    try {
      await upload.mutateAsync({ patient_id: patientId, file, kind, note: note.trim() || undefined })
      toast.success('File saved')
      onClose()
    } catch (error) {
      // The reason is about the file, so show that instead of "check the form".
      setProblem((error instanceof ApiError && error.fields.file) || errorMessage(error))
    }
  }

  return (
    <ResponsiveSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title="Add file"
      description={<span className="block truncate">{file.name}</span>}
      footer={
        <Button disabled={upload.isPending} onClick={() => void save()}>
          {upload.isPending ? 'Saving...' : 'Save file'}
        </Button>
      }
    >
      <div className="grid gap-4">
        {preview && <img src={preview} alt="The file you chose" className="mx-auto max-h-[36dvh] rounded-lg object-contain" />}
        <Segmented
          label="What is it?"
          className="flex"
          value={kind}
          onChange={setKind}
          options={(Object.keys(KINDS) as FileKind[]).map((value) => ({ value, label: KINDS[value] }))}
        />
        <FormField label="Note" optional>
          {(field) => (
            <Input {...field} value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="For example: tooth 36, before filling" />
          )}
        </FormField>
        <InlineError>{problem}</InlineError>
      </div>
    </ResponsiveSheet>
  )
}
