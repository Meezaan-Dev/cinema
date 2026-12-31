import { toPng } from 'html-to-image'

function slugifyFilename(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'lobby-ticket'
  )
}

export interface GeneratedTicketPng {
  dataUrl: string
  blob: Blob
  file: File
  filename: string
}

export function isLikelyMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent || ''
  return /Android|iPhone|iPad|iPod|Mobile/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

export function canShareFiles(file: File): boolean {
  if (typeof navigator === 'undefined' || !navigator.share || !navigator.canShare) {
    return false
  }
  try {
    return navigator.canShare({ files: [file] })
  } catch {
    return false
  }
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',')
  const mimeMatch = header?.match(/:(.*?);/)
  const mime = mimeMatch?.[1] || 'image/png'
  const binary = atob(base64 || '')
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return new Blob([bytes], { type: mime })
}

export async function generateTicketPng(
  element: HTMLElement,
  movieTitle: string,
  watchedAt: string,
  backgroundColor = '#121211'
): Promise<GeneratedTicketPng> {
  if (document.fonts?.ready) {
    await document.fonts.ready
  }

  const dataUrl = await toPng(element, {
    pixelRatio: 3,
    cacheBust: true,
    backgroundColor,
  })

  const safeTitle = slugifyFilename(movieTitle)
  const safeDate = watchedAt.replace(/[^0-9-]/g, '').slice(0, 10) || 'ticket'
  const filename = `${safeTitle}-${safeDate}.png`
  const blob = dataUrlToBlob(dataUrl)
  const file = new File([blob], filename, { type: 'image/png' })

  return { dataUrl, blob, file, filename }
}

export function downloadTicketDataUrl(dataUrl: string, filename: string): void {
  const link = document.createElement('a')
  link.download = filename
  link.href = dataUrl
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}

export type ShareImageResult = 'shared' | 'cancelled' | 'unsupported' | 'blocked'

export async function shareTicketImageFile(
  file: File,
  title: string
): Promise<ShareImageResult> {
  if (!canShareFiles(file)) {
    return 'unsupported'
  }
  try {
    await navigator.share({
      files: [file],
      title,
    })
    return 'shared'
  } catch (err) {
    const name = (err as Error)?.name
    if (name === 'AbortError') return 'cancelled'
    if (name === 'NotAllowedError') return 'blocked'
    return 'unsupported'
  }
}
