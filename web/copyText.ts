import { notifications } from '@mantine/notifications'
import { t } from './messages.ts'

/** The clipboard API only exists on secure pages, so other pages copy from a hidden field. */
export async function copyText(text: string, message: string) {
  const copied = await (navigator.clipboard?.writeText(text).then(() => true) ?? copyFromField(text)).catch(() =>
    copyFromField(text),
  )
  notifications.show(copied ? { message } : { color: 'red', message: t.copyFailed })
}

async function copyFromField(text: string): Promise<boolean> {
  const field = document.createElement('textarea')
  field.value = text
  field.style.position = 'fixed'
  document.body.append(field)
  field.select()
  const copied = document.execCommand('copy')
  field.remove()
  return copied
}
