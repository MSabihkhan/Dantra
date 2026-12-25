import { useState } from 'react'
import { toast } from 'sonner'
import { errorMessage } from '@/api/client'
import { type PortalMode, type PortalSettings, usePortalSettings, useSavePortalSettings } from '@/api/clinic'
import { ChoiceChip } from '@/components/shared/choices'
import { InlineError, QueryView } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { HoursChoice } from './hours-choice'
import { formatHours, reminderIsLate } from './hours-text'
import { Note, SaveBar, Section, SwitchRow } from './parts'

const MODES: { value: PortalMode; label: string }[] = [
  { value: 'self', label: 'Patient does it' },
  { value: 'request', label: 'Staff approve' },
  { value: 'off', label: 'Not allowed' },
]
const EXPLAIN: Record<'move' | 'cancel', Record<PortalMode, string>> = {
  move: {
    self: 'The patient picks a free time and the visit moves at once.',
    request: 'The patient asks for a time. You accept or decline it under Change requests.',
    off: 'The patient has to call the clinic.',
  },
  cancel: {
    self: 'The patient cancels and the time becomes free at once.',
    request: 'The patient asks to cancel. You accept or decline it under Change requests.',
    off: 'The patient has to call the clinic.',
  },
}

export function PatientPageSection() {
  const settings = usePortalSettings()
  // After a save the form starts again from what the server stored.
  return (
    <Section title="Patient page and reminders" about="Each patient gets a private link to see their visits.">
      <QueryView query={settings}>{(saved) => <SettingsForm key={JSON.stringify(saved)} saved={saved} />}</QueryView>
    </Section>
  )
}

function SettingsForm({ saved }: { saved: PortalSettings }) {
  const save = useSavePortalSettings()
  const [draft, setDraft] = useState(saved)
  const [round, setRound] = useState(0) // Undo also resets the number boxes
  const [problem, setProblem] = useState('')
  const set = (part: Partial<PortalSettings>) => setDraft({ ...draft, ...part })
  const changed = JSON.stringify(draft) !== JSON.stringify(saved)
  const canChange = draft.move_mode !== 'off' || draft.cancel_mode !== 'off'
  const earlier = [48, 72, 168].find((hours) => hours > draft.change_cutoff_hours)

  async function send() {
    if (Number.isNaN(draft.change_cutoff_hours) || Number.isNaN(draft.reminder_hours)) return setProblem('Check the number of hours.')
    setProblem('')
    try {
      await save.mutateAsync(draft)
      toast.success('Saved')
    } catch (error) {
      setProblem(errorMessage(error))
    }
  }

  return (
    <>
      <div key={round} className="grid gap-8">
        <section aria-label="Patient page" className="grid gap-6">
          <SwitchRow
            label="Patient page is on"
            hint="Off means that no patient link works."
            checked={draft.portal_enabled}
            onChange={(portal_enabled) => set({ portal_enabled })}
          />
          {draft.portal_enabled && (
            <>
              <ModeChoice label="Moving a visit" kind="move" value={draft.move_mode} onChange={(move_mode) => set({ move_mode })} />
              <ModeChoice label="Cancelling a visit" kind="cancel" value={draft.cancel_mode} onChange={(cancel_mode) => set({ cancel_mode })} />
              {canChange && (
                <HoursChoice
                  label="Online changes stop"
                  hint="After this the patient has to call the clinic."
                  presets={[0, 6, 12, 24, 48]}
                  min={0}
                  name={(hours) => (hours === 0 ? 'When the visit starts' : `${formatHours(hours)} before`)}
                  value={draft.change_cutoff_hours}
                  onChange={(change_cutoff_hours) => set({ change_cutoff_hours })}
                />
              )}
            </>
          )}
        </section>

        <section aria-label="Reminders" className="grid gap-4 border-t pt-6">
          <Note>
            <span className="font-medium">Reminder emails start when we switch them on for your clinic.</span> Your choice is saved for then. Until that day, use the
            reminder list on the Today page.
          </Note>
          <HoursChoice
            label="Send the reminder"
            hint="How long before the visit."
            presets={[3, 12, 24, 48, 72]}
            min={1}
            name={(hours) => `${formatHours(hours)} before`}
            value={draft.reminder_hours}
            onChange={(reminder_hours) => set({ reminder_hours })}
          />
          {reminderIsLate(draft) && (
            <Note>
              <p>
                With these times the reminder arrives when online changes have already stopped, so patients would have to call you to change a visit.
              </p>
              {earlier && (
                <Button variant="link" className="h-auto min-h-11 px-0 whitespace-normal md:min-h-8" onClick={() => { set({ reminder_hours: earlier }); setRound(round + 1) }}>
                  Remind {formatHours(earlier)} before instead
                </Button>
              )}
            </Note>
          )}
        </section>
        <InlineError>{problem}</InlineError>
      </div>
      <SaveBar
        show={changed}
        busy={save.isPending}
        onSave={() => void send()}
        onUndo={() => {
          setDraft(saved)
          setRound(round + 1)
          setProblem('')
        }}
      />
    </>
  )
}

interface ModeChoiceProps {
  label: string
  kind: 'move' | 'cancel'
  value: PortalMode
  onChange: (mode: PortalMode) => void
}
function ModeChoice({ label, kind, value, onChange }: ModeChoiceProps) {
  return (
    <section aria-label={label} className="grid gap-3">
      <h3 className="text-sm font-medium">{label}</h3>
      <div className="flex flex-wrap gap-2">
        {MODES.map((mode) => (
          <ChoiceChip key={mode.value} selected={value === mode.value} onClick={() => onChange(mode.value)}>
            {mode.label}
          </ChoiceChip>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">{EXPLAIN[kind][value]}</p>
    </section>
  )
}
