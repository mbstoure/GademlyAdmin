import { supabase } from './supabase'
import { parseUA } from './userAgent'

export interface EmailDesign {
  logoUrl: string
  logoWidth: number
  align: string
  font: string
  backgroundColor: string
  headerColor: string
  headingColor: string
  textColor: string
  buttonColor: string
  buttonTextColor: string
  buttonShape: string
  footer: string
}

export interface EmailContent {
  subject: string
  heading: string
  body: string
  button: string
  note: string
}

export interface EmailSettings {
  design: EmailDesign
  defaultDesign: EmailDesign
  testAddress: string
  templates: { id: string; name: string; description: string; placeholders: string[]; defaults: EmailContent; content: EmailContent }[]
}

interface EmailDraft { id: string; design: EmailDesign; content: EmailContent }

export interface AdminSession {
  id: string
  browser: string
  os: string
  device: string
  loginAt: string
  lastActive: string
  isCurrent: boolean
}

const BASE = import.meta.env.VITE_API_URL as string
const DEV_BYPASS = import.meta.env.VITE_DEV_BYPASS === 'true'
const ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string

async function getToken(forceRefresh = false): Promise<string | null> {
  if (DEV_BYPASS) return ANON_KEY
  if (forceRefresh) {
    // Only called after a 401 — try to get a fresh token
    const { data } = await supabase.auth.refreshSession()
    return data.session?.access_token ?? null
  }
  const { data } = await supabase.auth.getSession()
  return data.session?.access_token ?? null
}

async function req<T = unknown>(method: string, path: string, body?: unknown, isRetry = false): Promise<T> {
  const token = await getToken(isRetry)
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      // The browser sets the type for uploads, including the part boundary
      ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: body instanceof FormData ? body : JSON.stringify(body) } : {}),
  })
  // On 401, attempt a single token refresh and retry
  if (res.status === 401 && !isRetry) {
    console.warn('[Admin API] 401 received — refreshing session and retrying...')
    return req<T>(method, path, body, true)
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }))
    // Signed out from another device: end this login only
    if (err.code === 'SESSION_REVOKED') await supabase.auth.signOut({ scope: 'local' })
    throw new Error(err.error || 'Request failed')
  }
  return res.json()
}



// ── Stats ─────────────────────────────────────────────────────────────────
export const adminApi = {
  getStats: () => req<any>('GET', '/make-server-c6b0f6c0/admin/stats'),

  // Growth and Pro: prices and limits
  getPlans: () => req<any>('GET', '/make-server-c6b0f6c0/admin/plans'),
  updatePlans: (plans: unknown) => req<any>('PUT', '/make-server-c6b0f6c0/admin/plans', plans),

  // Users
  getUsers: () => req<any>('GET', '/make-server-c6b0f6c0/admin/users'),
  updateUser: (id: string, data: unknown) => req<any>('PUT', `/make-server-c6b0f6c0/admin/users/${id}`, data),
  deleteUser: (id: string) => req<any>('DELETE', `/make-server-c6b0f6c0/admin/users/${id}`),
  suspendUser: (id: string, suspended: boolean) => req<any>('PUT', `/make-server-c6b0f6c0/admin/users/${id}`, { suspended }),

  // Companies
  getCompanies: () => req<any>('GET', '/make-server-c6b0f6c0/admin/companies'),
  updateCompany: (id: string, data: unknown) => req<any>('PUT', `/make-server-c6b0f6c0/admin/companies/${id}`, data),
  deleteCompany: (id: string) => req<any>('DELETE', `/make-server-c6b0f6c0/admin/companies/${id}`),
  suspendCompany: (id: string, suspended: boolean) => req<any>('PUT', `/make-server-c6b0f6c0/admin/companies/${id}`, { suspended }),

  // Registrations (approval gate)
  getRegistrations: () => req<any>('GET', '/make-server-c6b0f6c0/admin/registrations'),
  approveRegistration: (id: string) => req<any>('POST', `/make-server-c6b0f6c0/admin/registrations/${id}/approve`),
  rejectRegistration: (id: string) => req<any>('POST', `/make-server-c6b0f6c0/admin/registrations/${id}/reject`),

  // Subscriptions
  getSubscriptions: () => req<any>('GET', '/make-server-c6b0f6c0/admin/subscriptions'),
  updateSubscription: (companyId: string, data: unknown) => req<any>('PUT', `/make-server-c6b0f6c0/admin/subscriptions/${companyId}`, data),
  recordPayment: (companyId: string, data: unknown) => req<any>('POST', `/make-server-c6b0f6c0/admin/subscriptions/${companyId}/record-payment`, data),
  recordRefund: (companyId: string, data: unknown) => req<any>('POST', `/make-server-c6b0f6c0/admin/subscriptions/${companyId}/refund`, data),
  suspendSubscription: (companyId: string) => req<any>('POST', `/make-server-c6b0f6c0/admin/subscriptions/${companyId}/suspend`, {}),
  reinstateSubscription: (companyId: string) => req<any>('POST', `/make-server-c6b0f6c0/admin/subscriptions/${companyId}/reinstate`, {}),
  addMonthToSubscription: (companyId: string) => req<any>('POST', `/make-server-c6b0f6c0/admin/subscriptions/${companyId}/add-month`, {}),
  sendExpiryReminder: (companyId: string) => req<any>('POST', `/make-server-c6b0f6c0/admin/subscriptions/${companyId}/send-expiry-reminder`, {}),
  getCompanyUsers: (companyId: string) => req<any>('GET', `/make-server-c6b0f6c0/admin/companies/${companyId}/users`),
  impersonateUser: (userId: string) => req<any>('POST', `/make-server-c6b0f6c0/admin/impersonate/user/${userId}`),

  // Forms
  getForms: () => req<any>('GET', '/make-server-c6b0f6c0/admin/forms'),
  setFormActive: (formId: string, isActive: boolean) => req<any>('PUT', `/make-server-c6b0f6c0/admin/forms/${formId}`, { isActive }),
  deleteForm: (formId: string) => req<any>('DELETE', `/make-server-c6b0f6c0/admin/forms/${formId}`),

  // Audit log
  getAuditLog: (opts?: { limit?: number; offset?: number; action?: string; company?: string; from?: string; to?: string; search?: string }) => {
    const params = new URLSearchParams()
    if (opts?.limit)   params.set('limit',   String(opts.limit))
    if (opts?.offset)  params.set('offset',  String(opts.offset))
    if (opts?.action)  params.set('action',  opts.action)
    if (opts?.company) params.set('company', opts.company)
    if (opts?.from)    params.set('from',    opts.from)
    if (opts?.to)      params.set('to',      opts.to)
    if (opts?.search)  params.set('search',  opts.search)
    const qs = params.toString()
    return req<any>('GET', `/make-server-c6b0f6c0/admin/audit-log${qs ? `?${qs}` : ''}`)
  },

  // Settings
  getSettings: () => req<any>('GET', '/make-server-c6b0f6c0/admin/settings'),
  updateSettings: (data: { allowNewSignups: boolean }) => req<any>('PUT', '/make-server-c6b0f6c0/admin/settings', data),
  makeDocumentsPrivate: () => req<any>('POST', '/make-server-c6b0f6c0/admin/storage/make-private', {}),

  // Emails
  getEmails: () => req<EmailSettings>('GET', '/make-server-c6b0f6c0/admin/emails'),
  saveEmailDesign: (design: EmailDesign) => req<{ design: EmailDesign }>('PUT', '/make-server-c6b0f6c0/admin/emails/design', design),
  saveEmailContent: (id: string, content: EmailContent) => req<{ content: EmailContent }>('PUT', `/make-server-c6b0f6c0/admin/emails/templates/${id}`, content),
  previewEmail: (draft: EmailDraft) => req<{ subject: string; html: string }>('POST', '/make-server-c6b0f6c0/admin/emails/preview', draft),
  sendTestEmail: (draft: EmailDraft) => req<{ sentTo: string }>('POST', '/make-server-c6b0f6c0/admin/emails/test', draft),
  uploadEmailLogo: (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return req<{ url: string }>('POST', '/make-server-c6b0f6c0/admin/emails/logo', form)
  },

  // Sessions
  // Marks this login as active and returns all of this admin's logins
  recordSession: () => req<{ sessions: AdminSession[] }>('POST', '/make-server-c6b0f6c0/sessions', parseUA(navigator.userAgent)),
  revokeSession: (sessionId: string) => req<any>('DELETE', `/make-server-c6b0f6c0/sessions/${sessionId}`),

  // Legal CMS
  getLegalDrafts: () => req<any>('GET', '/make-server-c6b0f6c0/admin/legal/drafts'),
  saveLegalDraft: (doc: string, draft: { lang: string; content: string; version: string; changes: string[] }) =>
    req<any>('PUT', `/make-server-c6b0f6c0/admin/legal/drafts/${doc}`, draft),
  getLegalConfig: () => req<any>('GET', '/make-server-c6b0f6c0/legal/config'),
  getLegalContent: (doc: string, lang = 'en') => req<any>('GET', `/make-server-c6b0f6c0/legal/content/${doc}?lang=${lang}`),
  publishLegal: (doc: string, payload: { version: string; changes: string[]; content: string; lang?: string }) =>
    req<any>('POST', '/make-server-c6b0f6c0/legal/publish', { doc, ...payload }),

  // Notifications
  getBroadcasts: (limit = 20) =>
    req<any>('GET', `/make-server-c6b0f6c0/admin/notifications/broadcasts?limit=${limit}`),
  broadcast: (payload: {
    title: string;
    body: string;
    link?: string;
    priority?: string;
    targetCompanyId?: string;
  }) => req<any>('POST', '/make-server-c6b0f6c0/admin/notifications/broadcast', payload),
  sendDigest: (digestType: 'daily' | 'weekly') =>
    req<any>('POST', '/make-server-c6b0f6c0/admin/notifications/send-digest', { digestType }),

  // Support tickets
  getSupportTickets: (opts?: { status?: string; limit?: number }) =>
    req<any>('GET', `/make-server-c6b0f6c0/admin/support/tickets${opts?.status ? `?status=${opts.status}` : ''}${opts?.limit ? `${opts?.status ? '&' : '?'}limit=${opts.limit}` : ''}`),
  getSupportTicket: (id: string) =>
    req<any>('GET', `/make-server-c6b0f6c0/admin/support/tickets/${id}`),
  updateSupportTicket: (id: string, data: { status?: string; adminNote?: string }) =>
    req<any>('PUT', `/make-server-c6b0f6c0/admin/support/tickets/${id}`, data),
  replyToTicket: (id: string, message: string) =>
    req<any>('POST', `/make-server-c6b0f6c0/admin/support/tickets/${id}/reply`, { message }),
  getUnresolvedTicketCount: () =>
    req<any>('GET', '/make-server-c6b0f6c0/admin/support/tickets/count?status=open'),
}
