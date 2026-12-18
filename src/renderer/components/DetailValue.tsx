import { useMemo } from 'react'

interface DetailValueProps {
  title: string
  value: unknown
  emptyLabel?: string
}

const formatJsonText = (value: string): string => {
  const trimmed = value.trim()
  if (!trimmed) return value

  try {
    return JSON.stringify(JSON.parse(trimmed), null, 2)
  } catch {
    // A body may be newline-delimited JSON instead of a single JSON document.
  }

  const lines = trimmed.split(/\r?\n/)
  if (lines.length > 1) {
    const formatted = lines.map((line) => {
      try {
        return JSON.stringify(JSON.parse(line), null, 2)
      } catch {
        return line
      }
    })
    if (formatted.some((line, index) => line !== lines[index])) return formatted.join('\n')
  }

  return value
}

export const DetailValue = ({ title, value, emptyLabel = '未记录' }: DetailValueProps) => {
  const content = useMemo(() => {
    if (value === undefined || value === null) return emptyLabel
    if (typeof value === 'string') {
      if (value.startsWith('base64:')) return `Base64 二进制数据：\n${value.slice('base64:'.length)}`
      return formatJsonText(value)
    }
    return JSON.stringify(value, null, 2)
  }, [emptyLabel, value])

  return (
    <section>
      <h3 className="mb-1.5 text-[10px] font-medium text-[var(--muted)]">{title}</h3>
      <pre className="m-0 max-h-96 overflow-auto whitespace-pre-wrap break-all rounded-md border border-[var(--border)] bg-[#0f1319] p-3 font-mono text-[9px] leading-relaxed text-[#c3ccd8]">{content}</pre>
    </section>
  )
}
