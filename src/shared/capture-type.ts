import type { CaptureRecord, CaptureResourceType } from './app-info'

export const CAPTURE_TYPE_LABELS: Record<CaptureResourceType | 'all', string> = {
  all: '全部',
  'fetch-xhr': 'Fetch/XHR',
  document: '文档',
  css: 'CSS',
  js: 'JS',
  font: '字体',
  image: '图片',
  media: '媒体',
  manifest: 'Manifest',
  socket: 'Socket',
  other: '其他',
}

export const CAPTURE_RESOURCE_TYPES = Object.keys(CAPTURE_TYPE_LABELS).filter((type) => type !== 'all') as CaptureResourceType[]

export const getCaptureResourceType = (record: CaptureRecord): CaptureResourceType => {
  if (record.resourceType) return record.resourceType
  if (record.method.startsWith('WS ')) return 'socket'

  let pathname = record.url
  try {
    pathname = new URL(record.url).pathname
  } catch {
    // Keep the raw URL for local files and other non-standard request targets.
  }
  const extension = pathname.split('.').pop()?.toLowerCase()
  const extensionTypes: Record<string, CaptureResourceType> = {
    css: 'css', js: 'js', mjs: 'js', cjs: 'js', jsx: 'js', ts: 'js', tsx: 'js',
    woff: 'font', woff2: 'font', ttf: 'font', otf: 'font', eot: 'font',
    png: 'image', jpg: 'image', jpeg: 'image', gif: 'image', svg: 'image', webp: 'image', ico: 'image', avif: 'image',
    mp3: 'media', wav: 'media', mp4: 'media', webm: 'media', ogg: 'media', m4a: 'media',
    webmanifest: 'manifest',
  }
  const extensionType = extension ? extensionTypes[extension] : undefined
  if (extensionType) return extensionType

  const contentType = Object.entries(record.responseHeaders ?? {})
    .find(([key]) => key.toLowerCase() === 'content-type')?.[1]?.toLowerCase() ?? ''
  const accept = Object.entries(record.requestHeaders ?? {})
    .find(([key]) => key.toLowerCase() === 'accept')?.[1]?.toLowerCase() ?? ''
  if (contentType.startsWith('text/html') || accept.includes('text/html')) return 'document'
  if (contentType.includes('manifest+json')) return 'manifest'
  if (/application\/(json|[^;]+\+json)|application\/graphql/i.test(contentType)) return 'fetch-xhr'
  if (contentType.includes('javascript') || contentType.includes('ecmascript')) return 'js'
  if (contentType.includes('text/css')) return 'css'
  if (contentType.startsWith('font/') || /font|woff|opentype|truetype/.test(contentType)) return 'font'
  if (contentType.startsWith('image/')) return 'image'
  if (contentType.startsWith('audio/') || contentType.startsWith('video/')) return 'media'
  if ((record.source === 'chromium' || record.source === 'node') && ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(record.method.toUpperCase())) return 'fetch-xhr'
  return 'other'
}
