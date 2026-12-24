import { t } from './messages.ts'

const MAX_BYTES = 10 * 1024 * 1024

/** Reads UTF-8, and the encodings that Excel uses on Windows. */
export async function readTextFile(file: Blob): Promise<string> {
  if (file.size > MAX_BYTES) throw new Error(t.fileTooLarge)
  const text = decode(new Uint8Array(await file.arrayBuffer()))
  if (text.includes('\0')) {
    throw new Error(t.notATextFile)
  }
  return text
}

function decode(bytes: Uint8Array<ArrayBuffer>): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}
