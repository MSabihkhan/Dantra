import { useState } from 'react'
import { toast } from 'sonner'
import { errorMessage } from '@/api/client'
import { type ChartTooth, type Patient, type ToothCondition, useAddFinding, usePatientChart } from '@/api/patients'
import { ChoiceChip, Segmented } from '@/components/shared/choices'
import { FormField } from '@/components/shared/form-field'
import { MedicalAlert } from '@/components/shared/medical-alert'
import { ResponsiveSheet } from '@/components/shared/responsive-sheet'
import { InlineError, QueryView } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useReadOnly } from '@/hooks/use-read-only'
import { ageFrom } from '@/lib/datetime'
import { orNull } from '@/lib/forms'
import { cn } from '@/lib/utils'
import { CONDITIONS, isChildTooth, parseWork, type Quadrant, TEETH } from './teeth'

type Dentition = 'adult' | 'child'
/** Around this age most front teeth are adult teeth. The switch is always there. */
const ADULT_TEETH_AGE = 10

export function ChartTab({ patient }: { patient: Patient }) {
  const query = usePatientChart(patient.id)
  const isChild = !!patient.date_of_birth && ageFrom(patient.date_of_birth) < ADULT_TEETH_AGE
  const [set, setSet] = useState<Dentition>(isChild ? 'child' : 'adult')
  const [picked, setPicked] = useState<string | null>(null)

  return (
    <QueryView query={query} skeleton={<Skeleton className="h-96" />}>
      {(rows) => {
        const chart = new Map(rows.map((row) => [row.tooth, row]))
        const marked = rows.filter((row) => row.condition || parseWork(row.work).length > 0)
        const hidden = marked.filter((row) => isChildTooth(row.tooth) !== (set === 'child')).length
        const other = set === 'adult' ? 'child' : 'adult'
        return (
          <>
            <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
              <Segmented
                label="Teeth"
                className="max-md:w-full"
                value={set}
                onChange={setSet}
                options={[
                  { value: 'adult', label: 'Adult teeth' },
                  { value: 'child', label: 'Child teeth' },
                ]}
              />
              <p className="text-sm text-muted-foreground">
                {hidden > 0 ? `${hidden} marked on the ${other} teeth too.` : 'Tap a tooth to add what you found.'}
              </p>
            </div>

            <div className="grid gap-x-6 gap-y-4 rounded-lg border bg-card p-3 max-md:-mx-2 md:grid-cols-2 md:p-5">
              {TEETH[set].map((quadrant) => (
                <QuadrantRow key={quadrant.name} quadrant={quadrant} chart={chart} onPick={setPicked} />
              ))}
            </div>
            <p className="mt-2 text-sm text-muted-foreground">
              Right and left are the patient's own. A dot means planned work.
            </p>

            <section aria-label="Marked teeth" className="mt-6">
              <h2 className="mb-2 text-sm font-medium text-muted-foreground">Marked teeth</h2>
              {marked.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nothing recorded yet.</p>
              ) : (
                <ul className="-mx-4 divide-y border-y bg-card md:mx-0 md:rounded-lg md:border">
                  {marked.map((row) => (
                    <li key={row.tooth}>
                      <button
                        type="button"
                        onClick={() => setPicked(row.tooth)}
                        className="flex min-h-12 w-full items-baseline gap-4 px-4 py-2.5 text-left text-sm transition-colors outline-none hover:bg-muted/60 focus-visible:bg-accent active:bg-muted"
                      >
                        <span className="w-6 shrink-0 font-semibold tabular-nums">{row.tooth}</span>
                        <ToothText row={row} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            {picked && <ToothSheet key={picked} tooth={picked} row={chart.get(picked)} patient={patient} onClose={() => setPicked(null)} />}
          </>
        )
      }}
    </QueryView>
  )
}

/** One quarter of the mouth. Eight across is the most that a finger can hit on a phone. */
function QuadrantRow({ quadrant, chart, onPick }: { quadrant: Quadrant; chart: Map<string, ChartTooth>; onPick: (tooth: string) => void }) {
  return (
    <section aria-label={quadrant.name} className="min-w-0">
      <h3 className="mb-1.5 text-xs text-muted-foreground">{quadrant.name}</h3>
      <div className={cn('grid gap-1', quadrant.teeth.length === 8 ? 'grid-cols-8' : 'grid-cols-5')}>
        {quadrant.teeth.map((tooth) => (
          <Tooth key={tooth} tooth={tooth} row={chart.get(tooth)} onPick={onPick} />
        ))}
      </div>
    </section>
  )
}

function Tooth({ tooth, row, onPick }: { tooth: string; row?: ChartTooth; onPick: (tooth: string) => void }) {
  const condition = row?.condition ? CONDITIONS[row.condition] : null
  const planned = parseWork(row?.work).some((work) => work.status === 'open')
  return (
    <button
      type="button"
      onClick={() => onPick(tooth)}
      aria-label={[`Tooth ${tooth}`, condition?.label, planned && 'work planned'].filter(Boolean).join(', ')}
      className={cn(
        'relative flex h-14 min-w-0 flex-col items-center justify-center rounded-md border transition-[background-color,border-color,transform] duration-150 outline-none hover:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.95]',
        !condition && 'bg-background',
        condition && !condition.needsCare && 'border-transparent bg-accent text-accent-foreground',
        condition?.needsCare && 'border-transparent bg-destructive/10 text-destructive',
        row?.condition === 'missing' && 'border-dashed border-input bg-transparent text-muted-foreground',
      )}
    >
      <span className={cn('text-sm font-medium tabular-nums', row?.condition === 'missing' && 'line-through')}>{tooth}</span>
      {condition && <span className="text-[0.625rem] leading-tight">{condition.short}</span>}
      {planned && <span className="absolute top-1 right-1 size-1.5 rounded-full bg-primary" aria-hidden />}
    </button>
  )
}

function ToothText({ row }: { row: ChartTooth }) {
  const condition = row.condition && CONDITIONS[row.condition]
  const work = parseWork(row.work)
  return (
    <span className="min-w-0">
      {condition && <span className={cn('font-medium', condition.needsCare && 'text-destructive')}>{condition.label}</span>}
      {work.map((item, i) => (
        <span key={i} className="block text-muted-foreground">
          {item.name}, {item.status === 'open' ? 'planned' : 'done'}
        </span>
      ))}
    </span>
  )
}

const SURFACES = [
  { value: 'M', label: 'Mesial (M)' },
  { value: 'O', label: 'Biting (O)' },
  { value: 'D', label: 'Distal (D)' },
  { value: 'B', label: 'Cheek (B)' },
  { value: 'L', label: 'Tongue (L)' },
]

interface ToothSheetProps {
  tooth: string
  row?: ChartTooth
  patient: Patient
  onClose: () => void
}
function ToothSheet({ tooth, row, patient, onClose }: ToothSheetProps) {
  const readOnly = useReadOnly()
  const add = useAddFinding()
  const [condition, setCondition] = useState<ToothCondition | null>(null)
  const [surfaces, setSurfaces] = useState<string[]>([])
  const [note, setNote] = useState('')
  const [problem, setProblem] = useState('')

  async function save() {
    setProblem('')
    try {
      await add.mutateAsync({
        patient_id: patient.id,
        tooth,
        condition: condition!,
        surface: SURFACES.map((s) => s.value).filter((s) => surfaces.includes(s)).join('') || null,
        note: orNull(note),
      })
      toast.success(`Tooth ${tooth}: ${CONDITIONS[condition!].label}`)
      onClose()
    } catch (error) {
      setProblem(errorMessage(error))
    }
  }

  return (
    <ResponsiveSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Tooth ${tooth}`}
      description={patient.full_name}
      footer={
        <Button disabled={!condition || add.isPending || readOnly} onClick={() => void save()}>
          {add.isPending ? 'Saving...' : condition ? `Save: ${CONDITIONS[condition].label}` : 'Choose what you found'}
        </Button>
      }
    >
      <div className="grid gap-5">
        <MedicalAlert text={patient.medical_alerts} variant="box" />
        {row && (row.condition || parseWork(row.work).length > 0) && (
          <div className="rounded-lg bg-muted px-3 py-2.5 text-sm">
            <p className="text-muted-foreground">Now</p>
            <ToothText row={row} />
          </div>
        )}
        <div role="group" aria-label="What did you find?" className="grid grid-cols-2 gap-2">
          {(Object.keys(CONDITIONS) as ToothCondition[]).map((key) => (
            <ChoiceChip key={key} selected={condition === key} onClick={() => setCondition(key)}>
              {CONDITIONS[key].label}
            </ChoiceChip>
          ))}
        </div>
        {condition && condition !== 'missing' && (
          <div role="group" aria-labelledby="surfaces" className="grid gap-2">
            <p id="surfaces" className="text-sm font-medium">
              Where on the tooth <span className="font-normal text-muted-foreground">(optional)</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {SURFACES.map(({ value, label }) => (
                <ChoiceChip
                  key={value}
                  selected={surfaces.includes(value)}
                  onClick={() => setSurfaces(surfaces.includes(value) ? surfaces.filter((s) => s !== value) : [...surfaces, value])}
                >
                  {label}
                </ChoiceChip>
              ))}
            </div>
          </div>
        )}
        {condition && (
          <FormField label="Note" optional hint="Saved in the record. The chart shows only the finding for now.">
            {(field) => <Input {...field} value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />}
          </FormField>
        )}
        <InlineError>{problem}</InlineError>
      </div>
    </ResponsiveSheet>
  )
}
