import { useEffect, useState } from 'react'
import type { SocketMessageSummary } from '../../shared/app-info'
import { DetailValue } from './DetailValue'

const timeFormat = new Intl.DateTimeFormat(undefined, {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  fractionalSecondDigits: 3,
  hourCycle: 'h23',
})

export const SocketMessages = ({ revision, connectionId, messages }: {
  revision: number
  connectionId: string
  messages: SocketMessageSummary[]
}) => {
  const [selectedId, setSelectedId] = useState<string>()

  if (messages.length === 0) return <p className="text-[var(--muted)]">暂无收发消息</p>

  return (
    <div className="grid gap-4">
      <div className="max-h-[46vh] overflow-auto rounded-md border border-[var(--border)]">
        <table className="w-full table-fixed text-left" aria-label="WebSocket 消息列表">
          <thead className="sticky top-0 bg-[#1b222d] text-[var(--muted)]">
            <tr>
              <th className="px-2 py-2 font-medium" scope="col">消息</th>
              <th className="w-[80px] px-2 py-2 text-right font-medium" scope="col">长度（B）</th>
              <th className="w-[94px] px-2 py-2 font-medium" scope="col">时间</th>
            </tr>
          </thead>
          <tbody>
            {messages.map((message) => {
              const sent = message.direction === 'sent'
              const direction = sent ? '发送' : '接收'
              const preview = message.preview || (message.preview === '' ? '空消息' : '正文未捕获')
              return (
                <tr key={message.id} className={message.id === selectedId ? 'bg-[#59b8a01c]' : 'hover:bg-white/[.04]'}>
                  <td className="border-t border-white/[.06]">
                    <button
                      className="flex w-full items-center gap-2 px-2 py-1.5 text-left font-mono"
                      type="button"
                      aria-pressed={message.id === selectedId}
                      onClick={() => setSelectedId(message.id)}
                    >
                      <span className={`shrink-0 ${sent ? 'text-[#8bbfae]' : 'text-[#9cb9e1]'}`}>{sent ? '↑' : '↓'} {direction}</span>
                      <span className="truncate text-[#c3ccd8]">{preview}</span>
                    </button>
                  </td>
                  <td className="border-t border-white/[.06] px-2 text-right font-mono text-[var(--muted)]">{message.byteLength}</td>
                  <td className="border-t border-white/[.06] px-2 font-mono text-[var(--muted)]">{timeFormat.format(new Date(message.timestamp))}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {selectedId && messages.some((message) => message.id === selectedId) && (
        <SocketMessageBody key={selectedId} revision={revision} connectionId={connectionId} messageId={selectedId} />
      )}
    </div>
  )
}

const SocketMessageBody = ({ revision, connectionId, messageId }: { revision: number; connectionId: string; messageId: string }) => {
  const [message, setMessage] = useState<{ body?: string } | null>()
  const [loadError, setLoadError] = useState(false)

  useEffect(() => {
    let active = true
    void window.netTrace.getSocketMessage(revision, connectionId, messageId).then((result) => {
      if (active) setMessage(result)
    }).catch(() => {
      if (active) setLoadError(true)
    })
    return () => { active = false }
  }, [revision, connectionId, messageId])

  if (!message) return <p className="text-[var(--muted)]">{loadError ? '无法加载消息' : message === null ? '此消息已超出保留范围' : '正在加载消息…'}</p>
  return <DetailValue title="消息内容" value={message.body === '' ? '空消息' : message.body} emptyLabel="正文未捕获" />
}
