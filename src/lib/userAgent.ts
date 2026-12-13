/** Names the browser, system and kind of device, for the sessions list. */
export function parseUA(ua: string): { browser: string; os: string; device: string } {
  let browser = 'Unknown'
  if (/Edg\//i.test(ua))          browser = 'Edge'
  else if (/OPR\//i.test(ua))     browser = 'Opera'
  else if (/Chrome\//i.test(ua))  browser = 'Chrome'
  else if (/Firefox\//i.test(ua)) browser = 'Firefox'
  else if (/Safari\//i.test(ua))  browser = 'Safari'

  const verMap: Record<string, string> = {
    Edge: 'Edg', Opera: 'OPR', Chrome: 'Chrome', Firefox: 'Firefox', Safari: 'Version',
  }
  const verKey = verMap[browser]
  if (verKey) {
    const m = ua.match(new RegExp(`${verKey}\\/(\\d+)`))
    if (m) browser += ` ${m[1]}`
  }

  let os = 'Unknown OS'
  if (/Windows NT 10/i.test(ua))    os = 'Windows 10/11'
  else if (/Windows NT/i.test(ua))  os = 'Windows'
  else if (/Mac OS X/i.test(ua)) {
    const m = ua.match(/Mac OS X ([\d_]+)/)
    os = m ? `macOS ${m[1].replace(/_/g, '.')}` : 'macOS'
  } else if (/Android/i.test(ua)) {
    const m = ua.match(/Android ([\d.]+)/)
    os = m ? `Android ${m[1]}` : 'Android'
  } else if (/iPhone OS/i.test(ua)) {
    const m = ua.match(/iPhone OS ([\d_]+)/)
    os = m ? `iOS ${m[1].replace(/_/g, '.')}` : 'iOS'
  } else if (/iPad/i.test(ua)) {
    os = 'iPadOS'
  } else if (/Linux/i.test(ua)) {
    os = 'Linux'
  }

  let device = 'Desktop'
  if (/Mobile|Android.*Mobile/i.test(ua)) device = 'Mobile'
  if (/iPad/i.test(ua))                   device = 'Tablet'

  return { browser, os, device }
}
