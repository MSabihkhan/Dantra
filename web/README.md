# Dental clinic web app

Staff screens for phones and computers. API: [../docs/api-contract.md](../docs/api-contract.md).

```powershell
npm install
npm run dev      # http://localhost:5173, sends /api to http://127.0.0.1:8000
npm run check    # lint, tests, type check, build. Run it before you finish.
```
Backend with sample data: `python -m app.cli demo`. Another address: set `DENTAL_API` before `npm run dev`.

## Where things are
| Folder | What |
|---|---|
| `src/api/` | One file per module: types, functions, keys, hooks. Every route in the contract is there |
| `src/app/` | Router, shell, menu (`nav.ts`), login guards, `useBranch()` |
| `src/components/ui/` | shadcn and Magic UI, restyled. Add more with `npx shadcn@latest add` |
| `src/components/shared/` | Our own parts. Look here first |
| `src/features/<name>/` | Screens. To build a page, replace its placeholder; its route already exists |
| `src/lib/` | Dates, money, phones, permissions, forms |

## Shared parts
`PageHeader`, `ResponsiveSheet`, `ConfirmSheet` (with reason), `DataList` (table or phone rows), `QueryView` (loading, error, empty, data), `EmptyState`, `ErrorState`, `InlineError`, `Money`, `Phone`, `StatusBadge`, `MedicalAlert`, `PatientPicker`, `PatientSummary`, `NewPatientForm`, `AddTreatmentSheet`, `SlotChips` (draws slots given to it), `DatePicker`, `DaySwitcher`, `TimeInput`, `FormField`, `NativeSelect`, `Segmented`, `ChoiceChip`, `Stepper`. From features: `VisitSheet`, `StatusButtons`, `MoveSheet`. Booking links: see the top of `booking-page.tsx`.

## Rules
- **Data:** read with the `use...` hooks inside `QueryView`. Write with the mutation hooks: they reload everything on screen, so never list keys yourself. Show `errorMessage(error)`; in forms use `showFormError`.
- **Dates** are text in Pakistan time. Use `lib/datetime`, never `new Date(text)`. "Today" is `todayText()`.
- **Money** is whole rupees: `<Money>`, `formatMoney`, `parseMoney`. Never animate an amount.
- **Roles:** `can(me.role, 'money.use')` hides what a role cannot do. The server decides.
- **Patients:** show `MedicalAlert` wherever a patient appears.
- **Phones first:** check 320, 375 and 1280 px. Use the normal `Button` and `Input` sizes: they are 44px high on touch screens. Prefer `NativeSelect`.
- **Look:** use the colour tokens in `index.css`, cobalt as the one accent, lime (`bg-highlight`) for the one thing to notice, light by default with a dark choice per device (check both), status always with words. Phosphor icons only. No emojis.
- **Motion:** short, only `transform` and `opacity`, never looping.
- **Mount sheets only while open** when they hold typed text, so old input never comes back.
- **Words:** short, plain English. Buttons say what they do.
- **Patient portal (`/my`):** `api/portal.ts` only, never the staff hooks. It has its own cookie.
