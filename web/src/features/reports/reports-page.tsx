import { useSearchParams } from 'react-router'
import { Segmented } from '@/components/shared/choices'
import { PageHeader } from '@/components/shared/page-header'
import { BlurFade } from '@/components/ui/blur-fade'
import { MoneyReport } from './money-report'
import { PilotReport } from './pilot-report'

export default function ReportsPage() {
  const [params, setParams] = useSearchParams()
  const view = params.get('view') === 'visits' ? 'visits' : 'money'
  return (
    <div className="max-w-4xl">
      <PageHeader title="Reports" />
      <Segmented
        label="Report"
        className="mb-6 flex max-w-sm"
        value={view}
        onChange={(next) => setParams(next === 'money' ? {} : { view: next }, { replace: true })}
        options={[
          { value: 'money', label: 'Money' },
          { value: 'visits', label: 'Visits' },
        ]}
      />
      <BlurFade key={view}>{view === 'money' ? <MoneyReport /> : <PilotReport />}</BlurFade>
    </div>
  )
}
