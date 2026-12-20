import { useMemo, useState, type FormEvent } from 'react'
import { firstDueDateFor, formatDate, today } from '@shared/dates'
import { buildSchedule, planProgress } from '@shared/installments'
import { centsToInput, formatMoney, parseMoney } from '@shared/money'
import type { AccountWithBalance, Category, InstallmentCategoryPart, InstallmentPlan } from '@shared/types'
import { AccountDot, accountOptions, categoryOptions, SearchSelect } from '../components/SearchSelect'
import { Badge, Button, Card, Empty, Field, FormActions, inputClass, Modal, MoneyInput, PageHeader, ProgressBar, Stat } from '../components/ui'
import { useApi, useMutate, useShowError } from '../lib/data'

const MONTH_OPTIONS = [3, 6, 9, 10, 12, 13, 15, 18, 24]

export function InstallmentsPage() {
  const plans = useApi(() => window.api.listInstallmentPlans())
  const accounts = useApi(() => window.api.listAccounts())
  const categories = useApi(() => window.api.listCategories())
  const [creating, setCreating] = useState(false)
  const [showFinished, setShowFinished] = useState(false)

  if (!plans || !accounts || !categories) return null
  const cards = accounts.filter((a) => a.type === 'credit' && !a.archived)
  const asOf = today()
  const withProgress = plans.map((p) => ({ plan: p, progress: planProgress(p.installments, asOf) }))
  const active = withProgress.filter((x) => x.progress.remainingCount > 0)
  const finished = withProgress.filter((x) => x.progress.remainingCount === 0)
  const thisMonth = asOf.slice(0, 7)
  const dueThisMonth = plans
    .flatMap((p) => p.installments)
    .filter((i) => i.dueDate.startsWith(thisMonth) && i.paidAt === null)
    .reduce((acc, i) => acc + i.amount, 0)

  return (
    <>
      <PageHeader
        title="Meses sin intereses"
        subtitle="Cuántos meses van, lo pagado y lo que falta de cada compra"
        actions={
          <Button onClick={() => setCreating(true)} disabled={cards.length === 0}>
            Nueva compra a meses
          </Button>
        }
      />

      <div className="mb-8 grid grid-cols-1 gap-4 md:grid-cols-3">
        <Stat label="Falta por pagar" cents={active.reduce((a, x) => a + x.progress.remainingAmount, 0)} tone="bad" />
        <Stat label="Cuotas pendientes este mes" cents={dueThisMonth} />
        <Stat label="Ya pagado" cents={withProgress.reduce((a, x) => a + x.progress.paidAmount, 0)} tone="good" />
      </div>

      {cards.length === 0 ? (
        <Empty>Registra primero una tarjeta de crédito en la sección Cuentas.</Empty>
      ) : active.length === 0 ? (
        <Empty>No tienes compras a meses activas.</Empty>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {active.map(({ plan }) => (
            <PlanCard key={plan.id} plan={plan} />
          ))}
        </div>
      )}

      {finished.length > 0 && (
        <div className="mt-8">
          <Button variant="ghost" onClick={() => setShowFinished((v) => !v)}>
            {showFinished ? 'Ocultar' : 'Ver'} compras liquidadas ({finished.length})
          </Button>
          {showFinished && (
            <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
              {finished.map(({ plan }) => (
                <PlanCard key={plan.id} plan={plan} />
              ))}
            </div>
          )}
        </div>
      )}

      <Modal title="Nueva compra a meses sin intereses" open={creating} onClose={() => setCreating(false)} wide>
        {creating && (
          <PlanForm cards={cards} categories={categories.filter((c) => c.kind === 'expense' && !c.archived)} onDone={() => setCreating(false)} />
        )}
      </Modal>
    </>
  )
}

function PlanCard({ plan }: { plan: InstallmentPlan }) {
  const mutate = useMutate()
  const [open, setOpen] = useState(false)
  const asOf = today()
  const p = planProgress(plan.installments, asOf)
  const done = p.remainingCount === 0

  function remove(): void {
    if (window.confirm(`¿Eliminar "${plan.description}"? También se quitará el cargo de la tarjeta.`)) {
      void mutate(() => window.api.deleteInstallmentPlan(plan.id))
    }
  }

  return (
    <Card>
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="font-medium text-slate-900">{plan.description}</div>
          <div className="mt-0.5 text-xs text-slate-500">
            <AccountDot color={plan.accountColor} className="mr-1 size-2" />
            {plan.accountName} · {formatDate(plan.purchaseDate)}
            {plan.categoryParts.length > 1
              ? ` · ${plan.categoryParts.map((c) => `${c.categoryName ?? 'Sin categoría'} ${formatMoney(c.amount)}`).join(' · ')}`
              : plan.categoryName && ` · ${plan.categoryName}`}
          </div>
        </div>
        <div className="text-right">
          <div className="text-lg font-semibold tabular-nums">{formatMoney(plan.totalAmount)}</div>
          <div className="text-xs text-slate-500">{plan.months} meses</div>
        </div>
      </div>

      <div className="mt-4 mb-1 flex justify-between text-sm">
        <span className="font-medium">
          {p.paidCount} de {plan.months} pagos
        </span>
        {done ? <Badge tone="emerald">Liquidada</Badge> : <span className="text-slate-500">faltan {p.remainingCount}</span>}
      </div>
      <ProgressBar value={p.paidCount} max={plan.months} />

      <dl className="mt-4 grid grid-cols-3 gap-2 text-sm">
        <div>
          <dt className="text-xs text-slate-500">Pagado</dt>
          <dd className="font-medium text-emerald-600 tabular-nums">{formatMoney(p.paidAmount)}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Falta</dt>
          <dd className="font-medium text-rose-600 tabular-nums">{formatMoney(p.remainingAmount)}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Próxima cuota</dt>
          <dd className="font-medium tabular-nums">
            {p.nextDue ? `${formatMoney(p.nextDue.amount)} · ${formatDate(p.nextDue.dueDate)}` : '—'}
          </dd>
        </div>
      </dl>

      {p.overdueCount > 0 && (
        <div className="mt-4 flex items-center justify-between rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          <span>
            {p.overdueCount} {p.overdueCount === 1 ? 'cuota vencida' : 'cuotas vencidas'} sin marcar como pagadas
          </span>
          <Button variant="secondary" onClick={() => mutate(() => window.api.markOverdueInstallmentsPaid(plan.id))}>
            Marcar pagadas
          </Button>
        </div>
      )}

      <div className="mt-4 flex gap-1 border-t border-slate-100 pt-3">
        <Button variant="ghost" onClick={() => setOpen((v) => !v)}>
          {open ? 'Ocultar calendario' : 'Ver calendario'}
        </Button>
        <Button variant="ghost" className="ml-auto" onClick={remove}>
          Eliminar
        </Button>
      </div>

      {open && (
        <table className="mt-2 w-full text-sm">
          <tbody className="divide-y divide-slate-100">
            {plan.installments.map((i) => {
              const overdue = i.paidAt === null && i.dueDate < asOf
              return (
                <tr key={i.id}>
                  <td className="py-1.5 pr-2">
                    <input
                      type="checkbox"
                      className="size-4 accent-indigo-600"
                      checked={i.paidAt !== null}
                      onChange={(e) => mutate(() => window.api.setInstallmentPaid(i.id, e.target.checked))}
                    />
                  </td>
                  <td className="py-1.5 text-slate-500">
                    {i.number}/{plan.months}
                  </td>
                  <td className={`py-1.5 ${overdue ? 'font-medium text-amber-700' : ''}`}>{formatDate(i.dueDate)}</td>
                  <td className="py-1.5 text-right tabular-nums">{formatMoney(i.amount)}</td>
                  <td className="py-1.5 pl-3 text-right">
                    {i.paidAt ? <Badge tone="emerald">Pagada</Badge> : overdue ? <Badge tone="amber">Vencida</Badge> : null}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </Card>
  )
}

/** Una categoría de la compra dividida mientras se captura; `key` solo sirve para React. */
interface CategoryRow {
  key: number
  categoryId: number | null
  amount: string
}

function SplitToggle({ checked, onChange }: { checked: boolean; onChange: () => void }) {
  return (
    <button
      type="button"
      className="text-xs font-medium text-indigo-600 hover:text-indigo-800"
      onClick={(e) => {
        // Dentro de un <label>, evitar que el clic abra también la lista de categorías.
        e.preventDefault()
        onChange()
      }}
    >
      {checked ? 'No dividir' : 'Dividir entre categorías'}
    </button>
  )
}

function suggestedFirstDue(card: AccountWithBalance | undefined, purchaseDate: string): string | null {
  if (!card?.statementDay || !card.dueDay || !purchaseDate) return null
  return firstDueDateFor(purchaseDate, card.statementDay, card.dueDay)
}

function PlanForm({ cards, categories, onDone }: { cards: AccountWithBalance[]; categories: Category[]; onDone: () => void }) {
  const mutate = useMutate()
  const showError = useShowError()
  const [accountId, setAccountId] = useState(cards[0].id)
  const [description, setDescription] = useState('')
  const [categoryId, setCategoryId] = useState<number | null>(null)
  const [purchaseDate, setPurchaseDate] = useState(today())
  const [total, setTotal] = useState('')
  const [months, setMonths] = useState(12)
  const card = cards.find((c) => c.id === accountId)
  // Mientras la persona no lo cambie a mano, el primer pago se calcula con el corte y el día de pago de la tarjeta.
  const [firstDueOverride, setFirstDueOverride] = useState<string | null>(null)
  const firstDueDate = firstDueOverride ?? suggestedFirstDue(card, purchaseDate) ?? ''

  const [split, setSplit] = useState(false)
  const [parts, setParts] = useState<CategoryRow[]>([])

  const totalCents = parseMoney(total)
  const schedule = useMemo(
    () => (totalCents && months > 0 && firstDueDate ? buildSchedule(totalCents, months, firstDueDate) : []),
    [totalCents, months, firstDueDate]
  )
  const assigned = parts.reduce((acc, p) => acc + (parseMoney(p.amount) ?? 0), 0)
  const remaining = (totalCents ?? 0) - assigned
  const catOptions = categoryOptions(categories)

  function toggleSplit(): void {
    if (split) {
      if (parts.length > 0) setCategoryId(parts[0].categoryId)
      setSplit(false)
      return
    }
    // La primera parte conserva la categoría elegida; la segunda se elige.
    if (parts.length < 2)
      setParts([
        { key: 0, categoryId, amount: '' },
        { key: 1, categoryId: null, amount: '' }
      ])
    setSplit(true)
  }

  function updatePart(key: number, change: Partial<CategoryRow>): void {
    setParts((rows) => rows.map((p) => (p.key === key ? { ...p, ...change } : p)))
  }

  /** Valida las partes; si exactamente una quedó vacía, se completa con lo que falta. */
  function readSplits(totalAmount: number): InstallmentCategoryPart[] | string {
    if (parts.length < 2) return 'Agrega al menos dos categorías para dividir la compra'
    if (new Set(parts.map((p) => p.categoryId)).size < parts.length) return 'Dos partes tienen la misma categoría; cambia una o júntalas'
    const result: InstallmentCategoryPart[] = []
    let blank: InstallmentCategoryPart | null = null
    for (const p of parts) {
      if (!p.amount.trim()) {
        if (blank) return 'Escribe el monto de cada categoría (puedes dejar solo una vacía para que se complete sola)'
        blank = { categoryId: p.categoryId, amount: 0 }
        result.push(blank)
        continue
      }
      const cents = parseMoney(p.amount)
      if (!cents) return 'Cada categoría necesita un monto mayor a cero'
      result.push({ categoryId: p.categoryId, amount: cents })
    }
    const sum = result.reduce((acc, p) => acc + p.amount, 0)
    if (blank) {
      if (sum >= totalAmount) return 'Las otras categorías ya cubren el total; quita la vacía o ajusta los montos'
      blank.amount = totalAmount - sum
      return result
    }
    if (sum !== totalAmount)
      return sum < totalAmount ? `Faltan ${formatMoney(totalAmount - sum)} por repartir` : `Las partes suman ${formatMoney(sum - totalAmount)} más que el total`
    return result
  }

  async function submit(e: FormEvent): Promise<void> {
    e.preventDefault()
    if (!totalCents) return showError('Escribe el monto total de la compra')
    if (!firstDueDate) return showError('Indica la fecha del primer pago')
    let categorySplits: InstallmentCategoryPart[] | undefined
    if (split) {
      const read = readSplits(totalCents)
      if (typeof read === 'string') return showError(read)
      categorySplits = read
    }
    const ok = await mutate(() =>
      window.api.createInstallmentPlan({
        accountId,
        categoryId: categorySplits?.[0].categoryId ?? categoryId,
        description,
        purchaseDate,
        totalAmount: totalCents,
        months,
        firstDueDate,
        categorySplits
      })
    )
    if (ok) onDone()
  }

  return (
    <form onSubmit={submit}>
      <div className="grid grid-cols-2 gap-x-4">
        <Field label="Tarjeta">
          <SearchSelect value={accountId} onChange={setAccountId} options={accountOptions(cards)} />
        </Field>
        {!split && (
          <Field label="Categoría" hint={<SplitToggle checked={false} onChange={toggleSplit} />}>
            <SearchSelect value={categoryId} onChange={setCategoryId} options={catOptions} />
          </Field>
        )}
      </div>
      <Field label="¿Qué compraste?">
        <input className={inputClass} value={description} onChange={(e) => setDescription(e.target.value)} autoFocus placeholder="Laptop, refrigerador..." />
      </Field>
      <div className="grid grid-cols-3 gap-x-4">
        <Field label="Fecha de compra">
          <input type="date" className={inputClass} value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} />
        </Field>
        <Field label="Monto total">
          <MoneyInput value={total} onChange={setTotal} />
        </Field>
        <Field label="Meses">
          <input
            className={inputClass}
            type="number"
            min={1}
            max={60}
            list="msi-months"
            value={months}
            onChange={(e) => setMonths(Number(e.target.value))}
          />
          <datalist id="msi-months">
            {MONTH_OPTIONS.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
        </Field>
      </div>
      <Field
        label="Fecha del primer pago"
        hint={
          card?.statementDay && card.dueDay
            ? `Calculada con el corte (día ${card.statementDay}) y pago (día ${card.dueDay}) de la tarjeta. Puedes cambiarla.`
            : 'Tip: si registras el día de corte y de pago en la tarjeta, esta fecha se calcula sola.'
        }
      >
        <input type="date" className={inputClass} value={firstDueDate} onChange={(e) => setFirstDueOverride(e.target.value)} />
      </Field>

      {split && (
        <div className="mb-3">
          <div className="mb-1 flex items-baseline justify-between">
            <span className="text-sm font-medium text-slate-700">Categorías de la compra</span>
            <SplitToggle checked onChange={toggleSplit} />
          </div>
          <div className="space-y-2">
            {parts.map((p) => (
              <div key={p.key} className="flex items-center gap-2 rounded-lg bg-slate-50 p-2 ring-1 ring-slate-200">
                <SearchSelect
                  className="min-w-0 flex-1"
                  aria-label="Categoría"
                  value={p.categoryId}
                  onChange={(id) => updatePart(p.key, { categoryId: id })}
                  options={catOptions}
                />
                <MoneyInput
                  className={`${inputClass} w-32! shrink-0 text-right`}
                  value={p.amount}
                  onChange={(v) => updatePart(p.key, { amount: v })}
                  placeholder={!p.amount && remaining > 0 ? centsToInput(remaining) : '0.00'}
                  aria-label="Monto de esta categoría"
                />
                <button
                  type="button"
                  className="shrink-0 rounded-md px-2 py-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 disabled:invisible"
                  onClick={() => setParts(parts.filter((x) => x.key !== p.key))}
                  disabled={parts.length <= 2}
                  aria-label="Quitar categoría"
                  title="Quitar categoría"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
          <div className="mt-2 flex items-center justify-between text-xs">
            <Button
              type="button"
              variant="ghost"
              className="-ml-3"
              onClick={() => setParts([...parts, { key: Math.max(-1, ...parts.map((x) => x.key)) + 1, categoryId: null, amount: '' }])}
            >
              + Agregar categoría
            </Button>
            <span className={remaining === 0 ? 'text-emerald-600' : remaining < 0 ? 'text-rose-600' : 'text-slate-500'}>
              {remaining === 0 ? 'Total cubierto' : remaining > 0 ? `Falta ${formatMoney(remaining)}` : `Sobran ${formatMoney(-remaining)}`}
            </span>
          </div>
          <span className="mt-1 block text-xs text-slate-500">
            Las cuotas se calculan sobre el total. Si dejas un monto vacío, se completa con lo que falta.
          </span>
        </div>
      )}

      {schedule.length > 0 && (
        <div className="mt-2 rounded-lg bg-slate-50 p-3 text-sm">
          <div className="font-medium">
            {months} pagos de {formatMoney(schedule[0].amount)}
            {schedule[schedule.length - 1].amount !== schedule[0].amount &&
              ` (el último de ${formatMoney(schedule[schedule.length - 1].amount)})`}
          </div>
          <div className="mt-1 text-slate-500">
            Del {formatDate(schedule[0].dueDate)} al {formatDate(schedule[schedule.length - 1].dueDate)}
          </div>
        </div>
      )}
      <FormActions onCancel={onDone} submitLabel="Registrar compra" />
    </form>
  )
}
