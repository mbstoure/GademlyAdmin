/** "approve_registration" → "Approve registration" */
export function actionLabel(action = ''): string {
  const text = action.replace(/_/g, ' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

const TONES: Record<string, string[]> = {
  green:  ['create', 'approve', 'activate', 'reinstate', 'record', 'add'],
  red:    ['delete', 'reject'],
  orange: ['suspend', 'pause', 'demote'],
  amber:  ['impersonate'],
}
const DOTS: Record<string, string> = { green: 'bg-green-500', red: 'bg-red-500', orange: 'bg-orange-500', amber: 'bg-amber-500', blue: 'bg-blue-500' }
const BADGES: Record<string, string> = {
  green:  'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300',
  red:    'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
  orange: 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300',
  amber:  'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  blue:   'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
}

const tone = (action = '') => Object.keys(TONES).find(t => TONES[t].includes(action.split('_')[0])) ?? 'blue'
export const actionDot = (action?: string) => DOTS[tone(action)]
export const actionBadge = (action?: string) => BADGES[tone(action)]
