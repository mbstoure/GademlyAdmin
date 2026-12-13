import { toast } from 'sonner'
import { adminApi } from './api'

/** Approves a sign-up or invitation and says whether the email really went out. */
export async function approveRegistration(id: string): Promise<void> {
  const { emailSent, link } = await adminApi.approveRegistration(id)
  if (emailSent) {
    toast.success('Approved. The email was sent.')
  } else if (link) {
    toast.warning('Approved, but the email could not be sent. Send them this link yourself.', {
      duration: Infinity,
      closeButton: true,
      action: { label: 'Copy link', onClick: () => navigator.clipboard.writeText(link) },
    })
  } else {
    toast.warning('Approved, but the email could not be sent.', { duration: Infinity, closeButton: true })
  }
}

/** Finds the waiting sign-up behind a company or user and approves it. */
export async function approvePending(match: { companyId?: string; userId?: string }): Promise<void> {
  const { pending = [] } = await adminApi.getRegistrations()
  const registration = pending.find((r: any) => r.type === 'company_signup'
    && (match.companyId ? r.companyId === match.companyId : r.userId === match.userId))
  if (!registration) throw new Error('No waiting registration was found for this account.')
  await approveRegistration(registration.id)
}
