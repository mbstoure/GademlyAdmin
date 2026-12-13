import { useEffect, useState, useCallback, type ReactNode } from 'react'
import { adminApi } from '../lib/api'
import {
  Loader2, Pencil, Check, X, ChevronDown, ChevronUp, PauseCircle, PlayCircle,
  PlusCircle, Bell, DollarSign, AlertTriangle, Inbox, Undo2,
} from 'lucide-react'
import { toast } from 'sonner'

type PlanId = 'growth' | 'pro'
interface Plan {
  id: PlanId
  name: string
  monthlyPrice: number
  annualPrice: number
  maxUsers: number
  maxStudents: number
}
type Plans = Record<PlanId, Plan>

const PLAN_IDS: PlanId[] = ['growth', 'pro']
/** Companies on a plan from before Growth and Pro keep it under this choice */
const KEEP_EARLIER = 'earlier'

const STATUS_BADGE: Record<string, string> = {
  active:   'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300',
  trialing: 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300',
  grace:    'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
}
const PROBLEM_BADGE = 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300'

const INPUT = 'flex h-9 w-full rounded-md border border-input bg-input-background px-2 py-1.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
const PRIMARY = 'inline-flex justify-center items-center gap-2 h-9 rounded-md bg-primary text-primary-foreground text-sm font-medium px-4 hover:bg-primary/90 disabled:opacity-50 transition-colors'
const SMALL = 'inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-md border border-border hover:bg-accent disabled:opacity-50 transition-colors'

const isCurrent = (sub: any) => sub?.planVersion === 2
const fmtDate = (iso?: string | null) => iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'
const limit = (n: number | undefined) => n === -1 ? 'Unlimited' : String(n ?? '—')
const money = (n: number) => `$${n.toLocaleString('en-US')}`
const statusText = (s: string) => s.replace(/_/g, ' ')
const planLabel = (sub: any) => `${sub?.plan?.name || sub?.planId || 'No plan'}${isCurrent(sub) ? '' : ' (earlier plan)'}`
const toIso = (day: string) => new Date(`${day}T00:00:00Z`).toISOString()

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
  )
}

function Section({ title, open, onToggle, children }: { title: string; open: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <div>
      <button onClick={onToggle} aria-expanded={open} className="w-full flex items-center justify-between px-4 py-2.5 text-sm font-medium hover:bg-muted/40 transition-colors text-left">
        {title}
        {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
      </button>
      {open && <div className="px-4 pb-4 pt-3 space-y-3 bg-background">{children}</div>}
    </div>
  )
}

// ── One company's subscription ────────────────────────────────────────────────
function CompanyPanel({ sub, plans, onChanged }: { sub: any; plans: Plans; onChanged: () => Promise<void> }) {
  const current = isCurrent(sub)
  const request = sub.planRequest
  const [section, setSection] = useState<string | null>('payment')
  const [saving, setSaving] = useState(false)

  // Payment
  const [payPlan, setPayPlan] = useState<string>(
    request?.planId ?? (current ? (sub.effectiveStatus === 'trialing' ? sub.intendedPlanId : sub.planId) ?? 'growth' : KEEP_EARLIER),
  )
  const [months, setMonths] = useState<string>(request?.interval === 'quarterly' ? '3' : payPlan === KEEP_EARLIER ? '1' : '12')
  const [amount, setAmount] = useState('')
  const [reference, setReference] = useState('')
  const [note, setNote] = useState('')

  // Manual changes
  const [planId, setPlanId] = useState<string>(current ? sub.planId : KEEP_EARLIER)
  const [status, setStatus] = useState<string>(sub.status || 'active')
  const [endsAt, setEndsAt] = useState<string>((status === 'trialing' ? sub.trialEndsAt : sub.expiresAt)?.slice(0, 10) ?? '')

  const [refundAmount, setRefundAmount] = useState('')

  // Fill in the list price; it stays editable for credits and agreed prices
  useEffect(() => {
    const plan = plans[payPlan as PlanId]
    if (!plan) { setAmount(''); return }
    const n = Number(months)
    setAmount(String(n === 12 ? plan.annualPrice : plan.monthlyPrice * n))
  }, [payPlan, months, plans])

  const run = async (action: () => Promise<unknown>, done: string) => {
    setSaving(true)
    try {
      await action()
      toast.success(done)
      await onChanged()
    } catch (e: any) {
      toast.error(e.message || 'That didn’t work')
    } finally {
      setSaving(false)
    }
  }

  const recordPayment = () => run(() => adminApi.recordPayment(sub.companyId, {
    amount: Number(amount), currency: 'USD',
    period: months === '12' ? '1 year' : `${months} month${months === '1' ? '' : 's'}`,
    reference, note, extendMonths: Number(months),
    ...(payPlan === KEEP_EARLIER ? {} : { planId: payPlan, interval: months === '12' ? 'annual' : 'quarterly' }),
  }), 'Payment recorded')

  const saveChanges = () => run(() => adminApi.updateSubscription(sub.companyId, {
    ...(planId === KEEP_EARLIER ? { planId: sub.planId } : { planId, planVersion: 2 }),
    status,
    ...(endsAt ? { [status === 'trialing' ? 'trialEndsAt' : 'expiresAt']: toIso(endsAt) } : {}),
  }), 'Subscription saved')

  const recordRefund = () => {
    if (!confirm(`Record a ${money(Number(refundAmount))} refund? This ends the plan and makes the account view-only. Send the money separately.`)) return
    run(() => adminApi.recordRefund(sub.companyId, { amount: Number(refundAmount) }), 'Refund recorded')
  }

  const toggle = (id: string) => setSection(section === id ? null : id)
  const suspended = sub.effectiveStatus === 'suspended'
  const onTrial = current && !sub.startedAt
  const history: any[] = sub.billingHistory || []

  return (
    <div className="border-t border-border bg-muted/20">
      <div className="px-4 py-3 space-y-3">
        {request && (
          <p className="flex items-center gap-2 rounded-md border border-sky-300 bg-sky-50 px-3 py-2 text-sm text-sky-900 dark:border-sky-800 dark:bg-sky-950/30 dark:text-sky-200">
            <Inbox className="h-4 w-4 shrink-0" />
            Asked for {plans[request.planId as PlanId]?.name ?? request.planId}, {request.interval === 'annual' ? '1 year' : '3 months'}, {money(request.amount)} on {fmtDate(request.requestedAt)}. Send transfer details to {request.requestedByEmail}.
          </p>
        )}
        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          {([
            [onTrial ? 'Trial ends' : 'Paid until', fmtDate(onTrial ? sub.trialEndsAt : sub.expiresAt)],
            ['Seats', limit(sub.effectiveLimits?.maxUsers)],
            ['Students', limit(sub.effectiveLimits?.maxStudents)],
            ['Money-back until', sub.guaranteeActive ? fmtDate(sub.guaranteeEndsAt) : '—'],
          ] as const).map(([label, value]) => (
            <div key={label}>
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="font-semibold mt-0.5">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="flex gap-1.5 flex-wrap">
          <button disabled={saving} className={SMALL} onClick={() => run(() => adminApi.addMonthToSubscription(sub.companyId), onTrial ? 'Trial extended by a month' : 'A free month was added')}>
            <PlusCircle className="h-3 w-3" /> {onTrial ? 'Extend trial by a month' : 'Add a free month'}
          </button>
          <button disabled={saving} className={SMALL} onClick={() => run(async () => {
            const { emailSent, sentTo } = await adminApi.sendExpiryReminder(sub.companyId)
            if (!emailSent) throw new Error(`The email to ${sentTo} could not be sent. They still got a notification in the app.`)
          }, 'Reminder sent')}>
            <Bell className="h-3 w-3" /> Send reminder
          </button>
          {suspended
            ? <button disabled={saving} className={SMALL} onClick={() => run(() => adminApi.reinstateSubscription(sub.companyId), 'Reinstated')}><PlayCircle className="h-3 w-3" /> Reinstate</button>
            : <button disabled={saving} className={SMALL} onClick={() => run(() => adminApi.suspendSubscription(sub.companyId), 'Suspended')}><PauseCircle className="h-3 w-3" /> Suspend</button>}
        </div>
      </div>

      <div className="divide-y divide-border border-t border-border">
        <Section title="Record a bank transfer" open={section === 'payment'} onToggle={() => toggle('payment')}>
          <div className="grid sm:grid-cols-3 gap-3">
            <Field label="Plan">
              <select className={INPUT} value={payPlan} onChange={e => setPayPlan(e.target.value)}>
                {!current && <option value={KEEP_EARLIER}>Keep {sub.plan?.name || sub.planId} (earlier plan)</option>}
                {PLAN_IDS.map(id => <option key={id} value={id}>{plans[id].name}</option>)}
              </select>
            </Field>
            <Field label="Paid for">
              <select className={INPUT} value={months} onChange={e => setMonths(e.target.value)}>
                <option value="12">1 year</option>
                <option value="6">6 months</option>
                <option value="3">3 months</option>
                <option value="1">1 month</option>
              </select>
            </Field>
            <Field label="Amount received (USD)">
              <input type="number" min="1" className={INPUT} value={amount} onChange={e => setAmount(e.target.value)} />
            </Field>
            <Field label="Bank reference">
              <input className={INPUT} value={reference} onChange={e => setReference(e.target.value)} />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Note (the customer can’t see it)">
                <input className={INPUT} value={note} onChange={e => setNote(e.target.value)} />
              </Field>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            A renewal continues from the current end date, and unused trial days are added. Changing plan starts a new period today, so take any unused time off the amount you charge.
          </p>
          <button disabled={saving || !(Number(amount) > 0)} onClick={recordPayment} className={PRIMARY}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <DollarSign className="h-4 w-4" />} Record payment
          </button>
        </Section>

        <Section title="Change plan or dates without a payment" open={section === 'plan'} onToggle={() => toggle('plan')}>
          <div className="grid sm:grid-cols-3 gap-3">
            <Field label="Plan">
              <select className={INPUT} value={planId} onChange={e => setPlanId(e.target.value)}>
                {!current && <option value={KEEP_EARLIER}>Keep {sub.plan?.name || sub.planId} (earlier plan)</option>}
                {PLAN_IDS.map(id => <option key={id} value={id}>{plans[id].name}</option>)}
              </select>
            </Field>
            <Field label="Status">
              <select className={INPUT} value={status} onChange={e => {
                const next = e.target.value
                setStatus(next)
                setEndsAt((next === 'trialing' ? sub.trialEndsAt : sub.expiresAt)?.slice(0, 10) ?? '')
              }}>
                <option value="active">Active</option>
                <option value="trialing">Free trial</option>
                <option value="pending_payment">Waiting for payment</option>
                <option value="suspended">Suspended</option>
                {status === 'cancelled' && <option value="cancelled">Cancelled</option>}
              </select>
            </Field>
            <Field label={status === 'trialing' ? 'Trial ends' : 'Paid until'}>
              <input type="date" className={INPUT} value={endsAt} onChange={e => setEndsAt(e.target.value)} />
            </Field>
          </div>
          {!current && planId !== KEEP_EARLIER && (
            <p className="flex items-center gap-2 text-xs text-amber-600">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" /> This moves the company off its earlier plan and price, with the new limits.
            </p>
          )}
          <button disabled={saving} onClick={saveChanges} className={PRIMARY}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Save
          </button>
        </Section>

        {current && history.length > 0 && sub.status !== 'cancelled' && (
          <Section title={sub.guaranteeActive ? `Refund (money-back guarantee until ${fmtDate(sub.guaranteeEndsAt)})` : 'Refund (guarantee has ended)'} open={section === 'refund'} onToggle={() => toggle('refund')}>
            <div className="flex items-end gap-3">
              <Field label="Amount refunded (USD)">
                <input type="number" min="1" className={INPUT} value={refundAmount} onChange={e => setRefundAmount(e.target.value)} />
              </Field>
              <button disabled={saving || !(Number(refundAmount) > 0)} onClick={recordRefund} className={PRIMARY}>
                <Undo2 className="h-4 w-4" /> Record refund and end plan
              </button>
            </div>
          </Section>
        )}

        {history.length > 0 && (
          <Section title={`Payments (${history.length})`} open={section === 'history'} onToggle={() => toggle('history')}>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border text-muted-foreground text-left">
                    {['Date', 'Plan', 'Period', 'Amount', 'Reference', 'Note'].map(h => <th key={h} className="py-1.5 pr-3 font-medium">{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {history.map(r => (
                    <tr key={r.id} className="border-b border-border/40">
                      <td className="py-1.5 pr-3">{fmtDate(r.date)}</td>
                      <td className="py-1.5 pr-3 capitalize">{r.plan}</td>
                      <td className="py-1.5 pr-3">{r.period}</td>
                      <td className="py-1.5 pr-3 font-semibold">{r.amount} {r.currency}</td>
                      <td className="py-1.5 pr-3 text-muted-foreground">{r.reference || '—'}</td>
                      <td className="py-1.5 text-muted-foreground">{r.note || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
        )}
      </div>
    </div>
  )
}

// ── Growth and Pro ────────────────────────────────────────────────────────────
function PlanCard({ plan, onSave }: { plan: Plan; onSave: (plan: Plan) => Promise<void> }) {
  const [draft, setDraft] = useState<Plan | null>(null)
  const [saving, setSaving] = useState(false)

  const fields: [keyof Plan, string][] = [
    ['annualPrice', 'Yearly price (USD)'],
    ['monthlyPrice', 'Monthly rate (USD)'],
    ['maxUsers', 'Seats (-1 = unlimited)'],
    ['maxStudents', 'Active students (-1 = unlimited)'],
  ]
  const save = async () => {
    if (!draft) return
    setSaving(true)
    try { await onSave(draft); setDraft(null) } finally { setSaving(false) }
  }

  return (
    <div className="rounded-xl border bg-card p-5 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">{plan.name}</h3>
        {draft
          ? <div className="flex gap-1">
              <button aria-label="Cancel" onClick={() => setDraft(null)} className="p-1.5 rounded-md hover:bg-accent"><X className="h-4 w-4" /></button>
              <button aria-label="Save" onClick={save} disabled={saving} className="p-1.5 rounded-md bg-primary text-primary-foreground">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              </button>
            </div>
          : <button aria-label={`Edit ${plan.name}`} onClick={() => setDraft({ ...plan })} className="p-1.5 rounded-md hover:bg-accent text-muted-foreground"><Pencil className="h-4 w-4" /></button>}
      </div>
      {draft ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            {fields.map(([key, label]) => (
              <Field key={key} label={label}>
                <input type="number" className={INPUT} value={draft[key] as number} onChange={e => setDraft({ ...draft, [key]: Number(e.target.value) })} />
              </Field>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">New prices show in the app and on the website right away. New limits also apply to companies already on this plan.</p>
        </>
      ) : (
        <>
          <p><span className="text-2xl font-bold">{money(plan.annualPrice)}</span> <span className="text-sm text-muted-foreground">a year, or {money(plan.monthlyPrice * 3)} for 3 months</span></p>
          <p className="text-sm text-muted-foreground">Seats: {limit(plan.maxUsers)} · Active students: {limit(plan.maxStudents)}</p>
        </>
      )}
    </div>
  )
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function Subscriptions() {
  const [offer, setOffer] = useState<{ plans: Plans; trialDays: number; guaranteeDays: number } | null>(null)
  const [subs, setSubs] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [expanded, setExpanded] = useState<string | null>(null)
  const [search, setSearch] = useState('')

  const load = useCallback(async () => {
    try {
      const [p, s] = await Promise.all([adminApi.getPlans(), adminApi.getSubscriptions()])
      setOffer(p)
      setSubs(s.subscriptions || [])
      setError('')
    } catch (e: any) {
      setError(e.message || 'Could not load subscriptions')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const savePlan = async (plan: Plan) => {
    if (!offer) return
    try {
      const res = await adminApi.updatePlans({ ...offer.plans, [plan.id]: plan })
      setOffer({ ...offer, plans: res.plans })
      toast.success(`${plan.name} updated`)
    } catch (e: any) {
      toast.error(e.message || 'Could not save')
      throw e
    }
  }

  if (loading) return <div className="flex items-center gap-2 text-muted-foreground text-sm py-8"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div>
  if (!offer) return <p className="py-8 text-sm text-red-600">{error}</p>

  const filtered = subs
    .filter(s => s.companyName?.toLowerCase().includes(search.toLowerCase()))
    // Companies waiting for transfer details come first
    .sort((a, b) => Number(!!b.planRequest) - Number(!!a.planRequest))

  return (
    <div className="space-y-10">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Subscriptions</h1>
        <p className="text-muted-foreground mt-1">
          New companies get a {offer.trialDays}-day trial of Pro. Both plans have a {offer.guaranteeDays}-day money-back guarantee.
        </p>
      </div>

      <section className="grid gap-4 md:grid-cols-2">
        {PLAN_IDS.map(id => <PlanCard key={id} plan={offer.plans[id]} onSave={savePlan} />)}
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-xl font-semibold">Companies</h2>
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by name…" aria-label="Search companies" className={`${INPUT} max-w-xs`} />
        </div>
        {filtered.length === 0 ? (
          <p className="py-16 text-center text-sm text-muted-foreground">No companies found.</p>
        ) : (
          <div className="rounded-xl border bg-card overflow-hidden divide-y divide-border">
            {filtered.map(sub => {
              const open = expanded === sub.companyId
              const days = sub.trialDaysLeft ?? sub.daysUntilExpiry
              return (
                <div key={sub.companyId}>
                  <button onClick={() => setExpanded(open ? null : sub.companyId)} aria-expanded={open} className="w-full text-left px-5 py-4 hover:bg-accent/30 transition-colors flex items-center justify-between gap-3 flex-wrap">
                    <span className="flex items-center gap-3 flex-wrap">
                      <span className="font-semibold text-sm">{sub.companyName}</span>
                      <span className="text-xs text-muted-foreground">{planLabel(sub)}</span>
                      <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${STATUS_BADGE[sub.effectiveStatus] || PROBLEM_BADGE}`}>{statusText(sub.effectiveStatus)}</span>
                      {sub.planRequest && <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-sky-600 text-white">Plan request</span>}
                    </span>
                    <span className="flex items-center gap-3 text-xs text-muted-foreground">
                      {days != null && <span className={days <= 14 ? 'text-amber-600 font-medium' : ''}>{days < 0 ? `Ended ${-days}d ago` : `${days}d left`}</span>}
                      {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </span>
                  </button>
                  {/* Remount after a change so the forms start from the saved values */}
                  {open && <CompanyPanel key={`${sub.updatedAt}-${sub.planRequest?.requestedAt}`} sub={sub} plans={offer.plans} onChanged={load} />}
                </div>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
