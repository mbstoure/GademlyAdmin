import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Loader2, Mail, RotateCcw, Send, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { adminApi, type EmailContent, type EmailDesign, type EmailSettings } from '../lib/api'

const INPUT = 'w-full rounded-md border border-border bg-input-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
const PRIMARY = 'inline-flex justify-center items-center gap-2 h-9 rounded-md bg-primary text-primary-foreground text-sm font-medium px-4 hover:bg-primary/90 disabled:opacity-50 transition-colors'
const SECONDARY = 'inline-flex justify-center items-center gap-2 h-9 rounded-md border border-border text-sm font-medium px-3 hover:bg-accent disabled:opacity-50 transition-colors'

const COLORS: [keyof EmailDesign, string][] = [
  ['buttonColor', 'Button'],
  ['buttonTextColor', 'Button text'],
  ['headingColor', 'Title'],
  ['textColor', 'Text'],
  ['headerColor', 'Behind the logo'],
  ['backgroundColor', 'Page background'],
]

const FIELDS: { id: keyof EmailContent; label: string; rows?: number }[] = [
  { id: 'subject', label: 'Subject' },
  { id: 'heading', label: 'Title' },
  { id: 'body', label: 'Text', rows: 10 },
  { id: 'button', label: 'Button label' },
  { id: 'note', label: 'Small print', rows: 2 },
]

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
  )
}

export default function Emails() {
  const [saved, setSaved] = useState<EmailSettings | null>(null)
  const [loadError, setLoadError] = useState('')
  const [design, setDesign] = useState<EmailDesign | null>(null)
  const [drafts, setDrafts] = useState<Record<string, EmailContent>>({})
  const [id, setId] = useState('')
  const [tab, setTab] = useState<'design' | 'text'>('design')
  const [preview, setPreview] = useState({ subject: '', html: '' })
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState<'save' | 'test' | 'logo' | null>(null)
  const lastField = useRef<{ id: keyof EmailContent; el: HTMLInputElement | HTMLTextAreaElement } | null>(null)

  useEffect(() => {
    adminApi.getEmails().then(data => {
      setSaved(data)
      setDesign(data.design)
      setId(data.templates[0].id)
    }).catch(e => setLoadError(e.message || 'Could not load the emails'))
  }, [])

  const template = saved?.templates.find(t => t.id === id)
  const content = drafts[id] ?? template?.content

  // The server draws the preview, so it is exactly what gets sent
  useEffect(() => {
    if (!design || !content) return
    let stale = false
    const timer = setTimeout(async () => {
      try {
        const result = await adminApi.previewEmail({ id, design, content })
        if (!stale) { setPreview(result); setProblem('') }
      } catch (e) {
        if (!stale) setProblem((e as Error).message)
      }
    }, 300)
    return () => { stale = true; clearTimeout(timer) }
  }, [id, design, content])

  if (loadError) return <p className="py-8 text-sm text-red-600">{loadError}</p>
  if (!saved || !design || !template || !content) return <div className="flex items-center gap-2 text-muted-foreground text-sm py-8"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div>

  const designChanged = !same(design, saved.design)
  const changedTexts = saved.templates.filter(t => drafts[t.id] && !same(drafts[t.id], t.content))
  const changed = designChanged || changedTexts.length > 0
  const original = tab === 'design' ? same(design, saved.defaultDesign) : same(content, template.defaults)

  const set = (changes: Partial<EmailDesign>) => setDesign({ ...design, ...changes })
  const write = (changes: Partial<EmailContent>) => setDrafts({ ...drafts, [id]: { ...content, ...changes } })

  const run = async (kind: 'save' | 'test' | 'logo', action: () => Promise<void>) => {
    setBusy(kind)
    try { await action() } catch (e) { toast.error((e as Error).message) } finally { setBusy(null) }
  }

  const save = () => run('save', async () => {
    let next = saved
    try {
      if (designChanged) {
        next = { ...next, design: (await adminApi.saveEmailDesign(design)).design }
        setDesign(next.design)
      }
      for (const t of changedTexts) {
        const result = await adminApi.saveEmailContent(t.id, drafts[t.id]).catch(e => { throw new Error(`${t.name}: ${e.message}`) })
        next = { ...next, templates: next.templates.map(x => x.id === t.id ? { ...x, content: result.content } : x) }
        setDrafts(d => ({ ...d, [t.id]: result.content }))
      }
      toast.success('Saved. The next emails will use this.')
    } finally {
      setSaved(next)
    }
  })

  const sendTest = () => run('test', async () => {
    const { sentTo } = await adminApi.sendTestEmail({ id, design, content })
    toast.success(`Test sent to ${sentTo}`)
  })

  const uploadLogo = (file?: File) => file && run('logo', async () => set({ logoUrl: (await adminApi.uploadEmailLogo(file)).url }))

  const insert = (name: string) => {
    const target = lastField.current ?? { id: 'body' as const, el: null }
    const text = content[target.id]
    const at = target.el?.selectionStart ?? text.length
    write({ [target.id]: `${text.slice(0, at)}{${name}}${text.slice(target.el?.selectionEnd ?? at)}` })
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2"><Mail className="h-7 w-7 text-primary" /> Emails</h1>
          <p className="text-muted-foreground mt-1">The design and wording of the emails Gademly sends.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {changed && <span className="text-sm text-amber-600">Unsaved changes</span>}
          <button onClick={sendTest} disabled={!!busy || !!problem} className={SECONDARY} title={`Sends this email to ${saved.testAddress}`}>
            {busy === 'test' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Send me a test
          </button>
          <button onClick={save} disabled={!!busy || !changed} className={PRIMARY}>
            {busy === 'save' && <Loader2 className="h-4 w-4 animate-spin" />} Save
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-start">
        <section className="rounded-xl border bg-card shadow-sm p-5 space-y-5">
          <Field label="Email">
            <select value={id} onChange={e => { setId(e.target.value); lastField.current = null }} className={INPUT}>
              {saved.templates.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </Field>
          <p className="text-sm text-muted-foreground -mt-3">{template.description}</p>

          <div className="grid grid-cols-2 rounded-lg border p-1 text-sm font-medium">
            {([['design', 'Design (all emails)'], ['text', 'Text (this email)']] as const).map(([key, label]) => (
              <button key={key} onClick={() => setTab(key)} aria-pressed={tab === key}
                className={`rounded-md py-1.5 transition-colors ${tab === key ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}`}>{label}</button>
            ))}
          </div>

          {tab === 'design' ? (
            <>
              <div className="space-y-2">
                <span className="text-xs font-medium text-muted-foreground">Logo</span>
                <div className="flex flex-wrap items-center gap-3">
                  {design.logoUrl && <img src={design.logoUrl} alt="Current logo" className="h-12 max-w-32 object-contain rounded border bg-white p-1" />}
                  <label className={`${SECONDARY} cursor-pointer`}>
                    {busy === 'logo' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} Upload
                    <input type="file" accept="image/png,image/jpeg,image/gif" className="sr-only" disabled={!!busy}
                      onChange={e => { uploadLogo(e.target.files?.[0]); e.target.value = '' }} />
                  </label>
                  {design.logoUrl && <button onClick={() => set({ logoUrl: '' })} className="text-sm text-muted-foreground hover:text-foreground">Remove</button>}
                </div>
                <p className="text-xs text-muted-foreground">PNG, JPG or GIF, up to 1 MB.</p>
              </div>
              {design.logoUrl && (
                <Field label={`Logo width: ${design.logoWidth}px`}>
                  <input type="range" min={24} max={300} value={design.logoWidth} onChange={e => set({ logoWidth: Number(e.target.value) })} className="w-full" />
                </Field>
              )}
              <div className="grid sm:grid-cols-2 gap-3">
                {COLORS.map(([key, label]) => (
                  <Field key={key} label={label}>
                    <span className="flex gap-2">
                      <input type="color" value={/^#[0-9a-f]{6}$/i.test(String(design[key])) ? String(design[key]) : '#000000'} onChange={e => set({ [key]: e.target.value })}
                        aria-label={`${label} color`} className="h-9 w-10 shrink-0 cursor-pointer rounded border border-input bg-transparent p-0.5" />
                      <input value={design[key]} onChange={e => set({ [key]: e.target.value.trim() })} maxLength={7} aria-label={`${label} color code`} className={`${INPUT} font-mono`} />
                    </span>
                  </Field>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Button shape">
                  <select value={design.buttonShape} onChange={e => set({ buttonShape: e.target.value })} className={INPUT}>
                    <option value="square">Square</option><option value="rounded">Rounded</option><option value="pill">Pill</option>
                  </select>
                </Field>
                <Field label="Logo, title and button">
                  <select value={design.align} onChange={e => set({ align: e.target.value })} className={INPUT}>
                    <option value="center">Centered</option><option value="left">Left</option>
                  </select>
                </Field>
                <Field label="Font">
                  <select value={design.font} onChange={e => set({ font: e.target.value })} className={INPUT}>
                    <option value="sans">Modern</option><option value="serif">Georgia</option><option value="verdana">Verdana</option><option value="trebuchet">Trebuchet</option>
                  </select>
                </Field>
              </div>
              <Field label="Footer">
                <textarea value={design.footer} onChange={e => set({ footer: e.target.value })} rows={2} className={INPUT} />
              </Field>
            </>
          ) : (
            <>
              {FIELDS.map(({ id: field, label, rows }) => {
                const props = {
                  value: content[field], className: INPUT,
                  onFocus: (e: { currentTarget: HTMLInputElement | HTMLTextAreaElement }) => { lastField.current = { id: field, el: e.currentTarget } },
                  onChange: (e: { target: { value: string } }) => write({ [field]: e.target.value }),
                }
                return <Field key={`${id}-${field}`} label={label}>{rows ? <textarea rows={rows} {...props} /> : <input {...props} />}</Field>
              })}
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">These are filled in for each person. Click one to add it where you were typing.</p>
                <div className="flex flex-wrap gap-1.5">
                  {template.placeholders.map(name => (
                    <button key={name} onClick={() => insert(name)} className="rounded-md border px-2 py-1 font-mono text-xs hover:bg-accent">{`{${name}}`}</button>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">Leave an empty line between paragraphs. Put ** on both sides of a word to make it bold.</p>
              </div>
            </>
          )}

          <button disabled={original} onClick={() => tab === 'design' ? setDesign(saved.defaultDesign) : write(template.defaults)}
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground disabled:opacity-40">
            <RotateCcw className="h-3.5 w-3.5" /> {tab === 'design' ? 'Go back to the original design' : 'Go back to the original text'}
          </button>
        </section>

        <section className="rounded-xl border bg-card shadow-sm overflow-hidden lg:sticky lg:top-0">
          <div className="border-b px-4 py-3 text-sm">
            <span className="text-muted-foreground">Subject: </span><span className="font-medium">{preview.subject}</span>
            {problem && <p role="alert" className="mt-1 text-red-600">{problem}</p>}
          </div>
          <iframe title="Email preview" sandbox="" srcDoc={preview.html} className="block h-[680px] w-full bg-white" />
          <p className="border-t px-4 py-2 text-xs text-muted-foreground">Names and dates here are examples.</p>
        </section>
      </div>
    </div>
  )
}
