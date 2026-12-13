import { useEffect, useState } from 'react'
import { adminApi } from '../lib/api'
import { approvePending } from '../lib/approve'
import {
  Search, Trash2, LogIn, X, Check, Loader2, Users, GraduationCap,
  Building2, Calendar, Mail, ShieldCheck, ShieldOff, Clock,
  AlertCircle, CheckCircle2, Ban, UserCircle2, ExternalLink,
} from 'lucide-react'
import { toast } from 'sonner'

const STATUS: Record<string, { label: string; dot: string }> = {
  active:          { label: 'Active', dot: 'bg-green-500' },
  trialing:        { label: 'Free trial', dot: 'bg-sky-500' },
  grace:           { label: 'Payment overdue', dot: 'bg-amber-500' },
  trial_expired:   { label: 'Trial ended', dot: 'bg-red-400' },
  expired:         { label: 'Expired', dot: 'bg-red-400' },
  pending_payment: { label: 'Waiting for payment', dot: 'bg-amber-500' },
  suspended:       { label: 'Suspended', dot: 'bg-red-400' },
  cancelled:       { label: 'Cancelled', dot: 'bg-red-400' },
}
const NO_SUBSCRIPTION = { label: 'Starts when approved', dot: 'bg-slate-400' }
const subscriptionOf = (c: any) => STATUS[c.subscriptionStatus] ?? NO_SUBSCRIPTION

function PlanBadge({ company }: { company: any }) {
  if (!company.planName) return <span className="text-xs text-muted-foreground">—</span>
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${
      company.isEarlierPlan
        ? 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
        : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'}`}>
      {company.planName}{company.isEarlierPlan ? ' (earlier plan)' : ''}
    </span>
  )
}

function fmt(iso?: string | null) {
  if (!iso) return '—'
  try { return new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }) }
  catch { return iso }
}
function fmtDate(iso?: string | null) {
  if (!iso) return '—'
  try { return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) }
  catch { return iso }
}
function timeAgo(iso?: string | null): string {
  if (!iso) return '—'
  const ms = new Date(iso).getTime()
  if (isNaN(ms)) return '—'
  const diff = Date.now() - ms
  const m = Math.floor(diff / 60_000)
  const h = Math.floor(diff / 3_600_000)
  const d = Math.floor(diff / 86_400_000)
  if (m < 2) return 'just now'
  if (m < 60) return `${m}m ago`
  if (h < 24) return `${h}h ago`
  if (d < 7) return `${d}d ago`
  return fmtDate(iso)
}

const ROLE_COLORS: Record<string, string> = {
  company_admin: 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300',
  agent:         'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  sub_agent:     'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300',
  university:    'bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300',
}

// ── Impersonate User Picker Modal ─────────────────────────────────────────────
function ImpersonateModal({ companyId, companyName, onClose }: {
  companyId: string
  companyName: string
  onClose: () => void
}) {
  const [users, setUsers] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)

  useEffect(() => {
    adminApi.getCompanyUsers(companyId)
      .then(r => setUsers(r.users || []))
      .catch((e: any) => toast.error(e.message || 'Failed to load company users'))
      .finally(() => setLoading(false))
  }, [companyId])

  const handleLoginAs = async (user: any) => {
    setBusyId(user.id)
    // Opened on the click itself: browsers block tabs opened after waiting for the server
    const tab = window.open('', '_blank')
    try {
      const { url } = await adminApi.impersonateUser(user.id)
      if (!tab) throw new Error('Your browser blocked the new tab. Allow pop-ups for this site and try again.')
      tab.opener = null
      tab.location.href = url
      toast.success(`Opened Gademly as ${user.email}`)
      onClose()
    } catch (e: any) {
      tab?.close()
      toast.error(e.message || 'Impersonation failed')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-lg max-h-[80vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <div>
            <h2 className="text-lg font-semibold">Login as User</h2>
            <p className="text-xs text-muted-foreground mt-0.5">{companyName} • Opens in a new tab</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-md hover:bg-accent transition-colors">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* User List */}
        <div className="overflow-y-auto flex-1 divide-y divide-border">
          {loading ? (
            <div className="flex items-center justify-center py-12 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading users…
            </div>
          ) : users.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              <UserCircle2 className="h-8 w-8 mx-auto mb-2 opacity-30" />
              Nobody in this company has an active account yet.
            </div>
          ) : (
            users.map(u => (
              <div key={u.id} className="flex items-center gap-4 px-6 py-3.5 hover:bg-accent/30 transition-colors">
                {/* Avatar */}
                <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                  <span className="text-sm font-semibold text-primary">
                    {(u.fullName || u.email || '?')[0].toUpperCase()}
                  </span>
                </div>

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm font-medium truncate">{u.fullName || u.email}</p>
                    <span className={`inline-flex px-1.5 py-0.5 rounded text-[11px] font-medium capitalize ${ROLE_COLORS[u.role] || ROLE_COLORS.agent}`}>
                      {u.roleName || u.role.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground truncate">{u.email}</p>
                  <div className="flex items-center gap-1 mt-0.5">
                    <Clock className="h-3 w-3 text-muted-foreground" />
                    <span className="text-[11px] text-muted-foreground">Last active: {timeAgo(u.lastActive)}</span>
                  </div>
                </div>

                {/* Action */}
                <button
                  onClick={() => handleLoginAs(u)}
                  disabled={busyId === u.id}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 disabled:opacity-50 transition-colors flex-shrink-0"
                >
                  {busyId === u.id
                    ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    : <ExternalLink className="h-3.5 w-3.5" />
                  }
                  Login as
                </button>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-border bg-muted/30 rounded-b-2xl">
          <p className="text-[11px] text-muted-foreground">
            <AlertCircle className="h-3 w-3 inline mr-1" />
            Impersonation tokens expire in 30 minutes and are single-use.
          </p>
        </div>
      </div>
    </div>
  )
}

// ── Detail Modal ──────────────────────────────────────────────────────────────
function CompanyModal({
  company, onClose, onSave, onDelete, onImpersonate, onSuspend, onApprove,
}: {
  company: any
  onClose: () => void
  onSave: (id: string, data: any) => Promise<void>
  onDelete: (id: string, name: string) => Promise<void>
  onImpersonate: (id: string) => void | Promise<void>
  onSuspend: (c: any) => Promise<void>
  onApprove: (id: string) => Promise<void>
}) {
  const [tab, setTab] = useState<'info' | 'edit'>('info')
  const [name, setName] = useState(company.name)
  const [saving, setSaving] = useState(false)
  const [busy, setBusy] = useState(false)

  const isPending   = company.status === 'pending_approval'
  const isSuspended = company.suspended === true

  const save = async () => {
    setSaving(true)
    await onSave(company.id, { name })
    setSaving(false)
    setTab('info')
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-background border rounded-2xl shadow-2xl w-full max-w-lg z-10 overflow-hidden flex flex-col max-h-[90vh]">

        {/* Header */}
        <div className="flex items-start justify-between p-5 border-b">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center">
              <Building2 className="h-6 w-6 text-primary" />
            </div>
            <div>
              <h2 className="font-bold text-lg leading-tight">{company.name}</h2>
              <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                <PlanBadge company={company} />
                {isSuspended && (
                  <span className="text-xs font-medium px-2 py-0.5 rounded bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300">
                    Suspended
                  </span>
                )}
                {isPending && (
                  <span className="text-xs font-medium px-2 py-0.5 rounded bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
                    Awaiting Approval
                  </span>
                )}
              </div>
            </div>
          </div>
          <button onClick={onClose} title="Close" className="p-1.5 rounded-md hover:bg-accent transition-colors text-muted-foreground">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b">
          {(['info', 'edit'] as const).map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={`flex-1 py-2.5 text-sm font-medium transition-colors capitalize
                ${tab === t ? 'border-b-2 border-primary text-primary' : 'text-muted-foreground hover:text-foreground'}`}>
              {t === 'info' ? 'Details' : 'Edit'}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'info' ? (
            <div className="space-y-4">
              {/* Info grid */}
              <div className="grid grid-cols-1 gap-3">
                {[
                  { icon: Building2, label: 'Company name', value: company.name },
                  { icon: Mail, label: 'Owner email', value: company.ownerEmail || '—' },
                  { icon: Users, label: 'Owner name', value: company.ownerName || '—' },
                  { icon: Calendar, label: 'Created', value: fmtDate(company.createdAt) },
                  { icon: Clock, label: 'Last activity', value: fmt(company.lastActivity || company.updatedAt) },
                ].map(({ icon: Icon, label, value }) => (
                  <div key={label} className="flex items-start gap-3 p-3 rounded-xl bg-muted/30">
                    <Icon className="h-4 w-4 text-muted-foreground mt-0.5 flex-shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs text-muted-foreground">{label}</p>
                      <p className="text-sm font-medium truncate">{value}</p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Usage */}
              <div className="p-3 rounded-xl bg-muted/30 space-y-2">
                <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide">Usage</p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="text-center">
                    <p className="text-2xl font-bold">{company.userCount ?? 0}</p>
                    <p className="text-xs text-muted-foreground flex items-center justify-center gap-1"><Users className="h-3 w-3" /> Users</p>
                  </div>
                  <div className="text-center">
                    <p className="text-2xl font-bold">{company.studentCount ?? 0}</p>
                    <p className="text-xs text-muted-foreground flex items-center justify-center gap-1"><GraduationCap className="h-3 w-3" /> Students</p>
                  </div>
                </div>
              </div>

              {/* Subscription status */}
              <div className="flex items-center gap-3 p-3 rounded-xl bg-muted/30">
                <div className={`w-2.5 h-2.5 rounded-full ${subscriptionOf(company).dot}`} />
                <div>
                  <p className="text-xs text-muted-foreground">Subscription</p>
                  <p className="text-sm font-medium">{subscriptionOf(company).label}</p>
                </div>
                {company.subscriptionEndsAt && (
                  <p className="text-xs text-muted-foreground ml-auto">Ends {fmtDate(company.subscriptionEndsAt)}</p>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Company name</label>
                <input value={name} onChange={e => setName(e.target.value)}
                  aria-label="Company name" placeholder="Company name"
                  className="flex h-10 w-full rounded-md border border-input bg-input-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
              </div>
              <p className="text-sm text-muted-foreground">To change the plan, go to Subscriptions.</p>
              <div className="flex justify-end gap-2 pt-2">
                <button onClick={() => setTab('info')}
                  className="px-4 py-2 rounded-md border text-sm font-medium hover:bg-accent transition-colors">
                  Cancel
                </button>
                <button onClick={save} disabled={saving}
                  className="flex items-center gap-2 px-4 py-2 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-50">
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                  Save
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="border-t p-4 flex flex-wrap gap-2">
          {isPending && (
            <button onClick={async () => { setBusy(true); await onApprove(company.id); setBusy(false); onClose() }}
              disabled={busy}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-green-600 text-white text-sm font-medium hover:bg-green-700 disabled:opacity-50">
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
              Approve & Send Email
            </button>
          )}

          <button onClick={async () => { setBusy(true); await onSuspend(company); setBusy(false) }}
            disabled={busy}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium disabled:opacity-50 transition-colors
              ${isSuspended
                ? 'bg-green-100 text-green-700 hover:bg-green-200 dark:bg-green-900/30 dark:text-green-300'
                : 'bg-amber-100 text-amber-700 hover:bg-amber-200 dark:bg-amber-900/30 dark:text-amber-300'}`}>
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : isSuspended ? <ShieldCheck className="h-3.5 w-3.5" /> : <ShieldOff className="h-3.5 w-3.5" />}
            {isSuspended ? 'Reactivate' : 'Suspend'}
          </button>

          <button onClick={async () => { setBusy(true); await onImpersonate(company.id); setBusy(false) }}
            disabled={busy}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-muted text-foreground text-sm font-medium hover:bg-accent disabled:opacity-50">
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <LogIn className="h-3.5 w-3.5" />}
            Login as
          </button>

          <button onClick={() => onDelete(company.id, company.name)}
            className="ml-auto flex items-center gap-1.5 px-3 py-2 rounded-lg bg-destructive/10 text-destructive text-sm font-medium hover:bg-destructive/20">
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Main Page ─────────────────────────────────────────────────────────────────
export default function Companies() {
  const [companies, setCompanies] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<any>(null)
  const [tab, setTab] = useState<'all' | 'pending'>('all')
  const [impersonateTarget, setImpersonateTarget] = useState<any | null>(null)

  const load = async () => {
    setLoading(true)
    try { setCompanies((await adminApi.getCompanies()).companies || []) } catch {}
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  const pending = companies.filter(c => c.status === 'pending_approval')
  const filtered = companies
    .filter(c => tab === 'pending' ? c.status === 'pending_approval' : true)
    .filter(c => `${c.name} ${c.ownerEmail} ${c.ownerName}`.toLowerCase().includes(search.toLowerCase()))

  // ── Handlers ────────────────────────────────────────────────────────────────
  const handleSave = async (id: string, data: any) => {
    try {
      await adminApi.updateCompany(id, data)
      toast.success('Company updated')
      load()
    } catch (e: any) { toast.error(e.message) }
  }

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Delete "${name}" and all its data? This cannot be undone.`)) return
    setSelected(null)
    try {
      await adminApi.deleteCompany(id)
      toast.success('Company deleted')
      load()
    } catch (e: any) { toast.error(e.message) }
  }

  const handleImpersonate = (companyId: string) => {
    const company = companies.find(c => c.id === companyId)
    if (company) setImpersonateTarget(company)
  }

  const handleSuspend = async (c: any) => {
    const suspend = !c.suspended
    if (suspend && !confirm(`Suspend "${c.name}"? Everyone in this company is locked out until you reactivate it.`)) return
    try {
      await adminApi.suspendCompany(c.id, suspend)
      toast.success(suspend ? 'Company suspended' : 'Company reactivated')
      load()
      // Update selected if open
      setSelected((prev: any) => prev?.id === c.id ? { ...prev, suspended: suspend } : prev)
    } catch (e: any) { toast.error(e.message) }
  }

  const handleApprove = async (id: string) => {
    try {
      await approvePending({ companyId: id })
      load()
    } catch (e: any) { toast.error(e.message) }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Companies</h1>
        <p className="text-muted-foreground mt-1">Manage all registered companies on the platform.</p>
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
        <div className="flex rounded-lg border overflow-hidden">
          {(['all', 'pending'] as const).map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={`px-4 py-2 text-sm font-medium transition-colors capitalize relative
                ${tab === t ? 'bg-primary text-primary-foreground' : 'bg-background text-muted-foreground hover:bg-accent'}`}>
              {t === 'all' ? 'All Companies' : 'Awaiting Approval'}
              {t === 'pending' && pending.length > 0 && (
                <span className="ml-1.5 inline-flex items-center justify-center w-4 h-4 text-[10px] font-bold rounded-full bg-amber-500 text-white">
                  {pending.length}
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search companies..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="flex h-10 w-full rounded-md border border-input bg-input-background pl-9 pr-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
        <span className="text-sm text-muted-foreground">{filtered.length} companies</span>
      </div>

      {/* Table */}
      <div className="rounded-xl border bg-card text-card-foreground shadow-sm overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16 text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading...
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center text-sm text-muted-foreground">
            {tab === 'pending' ? (
              <><CheckCircle2 className="h-8 w-8 mx-auto mb-2 opacity-30 text-green-500" /><p>No companies awaiting approval.</p></>
            ) : <p>No companies found.</p>}
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/40">
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">Company</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground hidden md:table-cell">Owner</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">Plan</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground hidden lg:table-cell">Status</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground hidden lg:table-cell">Usage</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground hidden xl:table-cell">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map(c => (
                <tr
                  key={c.id}
                  onClick={() => setSelected(c)}
                  className="hover:bg-accent/30 transition-colors cursor-pointer"
                >
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{c.name}</span>
                      {c.suspended && <Ban className="h-3.5 w-3.5 text-red-500" aria-label="Suspended" />}
                      {c.status === 'pending_approval' && <AlertCircle className="h-3.5 w-3.5 text-amber-500" aria-label="Awaiting Approval" />}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground hidden md:table-cell">{c.ownerEmail}</td>
                  <td className="px-4 py-3">
                    <PlanBadge company={c} />
                  </td>
                  <td className="px-4 py-3 hidden lg:table-cell">
                    <div className="flex items-center gap-1.5">
                      <div className={`w-1.5 h-1.5 rounded-full ${c.suspended ? 'bg-red-500' : c.status === 'pending_approval' ? 'bg-amber-500' : 'bg-green-500'}`} />
                      <span className="text-xs text-muted-foreground capitalize">
                        {c.suspended ? 'Suspended' : c.status === 'pending_approval' ? 'Pending' : 'Active'}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3 hidden lg:table-cell">
                    <span className="flex items-center gap-3 text-muted-foreground text-xs">
                      <span className="flex items-center gap-1"><Users className="h-3 w-3" /> {c.userCount ?? 0}</span>
                      <span className="flex items-center gap-1"><GraduationCap className="h-3 w-3" /> {c.studentCount ?? 0}</span>
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground hidden xl:table-cell">{fmtDate(c.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Detail modal */}
      {selected && (
        <CompanyModal
          company={selected}
          onClose={() => setSelected(null)}
          onSave={handleSave}
          onDelete={handleDelete}
          onImpersonate={handleImpersonate}
          onSuspend={handleSuspend}
          onApprove={handleApprove}
        />
      )}

      {/* Impersonate user-picker modal */}
      {impersonateTarget && (
        <ImpersonateModal
          companyId={impersonateTarget.id}
          companyName={impersonateTarget.name}
          onClose={() => setImpersonateTarget(null)}
        />
      )}
    </div>
  )
}
