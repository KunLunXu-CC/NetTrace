import { useEffect, useRef, useState } from 'react'
import { Card } from '@heroui/react'
import { Network, Search, Trash2, X } from 'lucide-react'
import type { CaptureDetail, CaptureList, CaptureResourceType } from '../../shared/app-info'
import { CAPTURE_RESOURCE_TYPES, CAPTURE_TYPE_LABELS } from '../../shared/capture-type'
import { DetailValue } from '../components/DetailValue'
import { SocketMessages } from '../components/SocketMessages'

const CAPTURE_REFRESH_MS = 500

const ClearCaptureButton = ({ label, onClear }: { label: string; onClear: () => Promise<boolean> }) => {
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)

  const clear = async () => {
    setPending(true)
    setFailed(false)
    try {
      setFailed(!await onClear())
    } catch {
      setFailed(true)
    } finally {
      setPending(false)
    }
  }

  return <div className="flex shrink-0 items-center gap-2">
    {failed && <span className="text-[10px] text-[#ed8585]" role="status">清空失败，请重试</span>}
    <button
      className="inline-flex h-7 items-center gap-1.5 rounded-md border border-[var(--border)] px-2 text-[10px] text-[var(--muted)] hover:bg-white/5 disabled:opacity-50"
      type="button"
      disabled={pending}
      onClick={() => void clear()}
    >
      <Trash2 size={12} aria-hidden="true" />
      {pending ? '正在清空…' : label}
    </button>
  </div>
}

export const ProjectPage = (props: {
  revision: number
  resourceTypeFilter: 'all' | CaptureResourceType
  setResourceTypeFilter: (value: 'all' | CaptureResourceType) => void
  filter: string
  setFilter: (value: string) => void
}) => {
  const { revision, filter, resourceTypeFilter } = props
  const [result, setResult] = useState<(CaptureList & { filter: string; type: typeof resourceTypeFilter })>()
  const listVersion = useRef(0)
  const [listRefresh, setListRefresh] = useState(0)
  const [listError, setListError] = useState(false)
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    let timer: number
    const isCurrent = () => active && listRefresh === listVersion.current
    const refresh = async () => {
      try {
        const list = await window.netTrace.getCaptureList({ revision, filter, type: resourceTypeFilter })
        if (isCurrent() && list) {
          setResult({ ...list, filter, type: resourceTypeFilter })
          setListError(false)
        }
      } catch {
        if (isCurrent()) setListError(true)
      } finally {
        if (isCurrent()) timer = window.setTimeout(() => void refresh(), CAPTURE_REFRESH_MS)
      }
    }
    void refresh()
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [revision, filter, resourceTypeFilter, listRefresh])

  const clearHistory = async () => {
    if (!await window.netTrace.clearCaptureHistory(revision)) return false
    listVersion.current += 1
    setResult(undefined)
    setListError(false)
    setSelectedRecordId(null)
    setListRefresh(listVersion.current)
    return true
  }

  const visibleRows = result?.filter === filter && result.type === resourceTypeFilter ? result.rows : []
  const total = result?.counts.all ?? 0
  return <div className="flex h-full min-h-0 flex-col px-5 py-5">
    <Card className="flex min-h-0 flex-1 !gap-0 !overflow-hidden !rounded-[9px] !border !border-[var(--border)] !bg-[#161c25d1]">
      <div className="flex min-h-[50px] shrink-0 items-center justify-between gap-4 px-4 py-2">
        <div>
          <h2 className="m-0 text-[11px] font-medium text-[#dce1e8]">网络请求</h2>
          <p className="mt-1 text-[9px] text-[var(--subtle)]">共 {total} 条 · 当前展示 {visibleRows.length} 条</p>
        </div>
        <div className="flex items-center gap-2">
          <ClearCaptureButton label="清空项目数据" onClear={clearHistory} />
          <label className="flex h-7 items-center gap-1.5 rounded-md border border-[var(--border)] px-2 text-[var(--muted)]">
            <Search size={12} />
            <input className="w-40 bg-transparent text-[10px] outline-none placeholder:text-[var(--subtle)]" placeholder="筛选 URL 或方法" value={props.filter} onChange={(event) => props.setFilter(event.target.value)} />
          </label>
        </div>
      </div>
      <div className="flex shrink-0 gap-1 overflow-x-auto border-y border-white/[.07] px-3 py-2">
        {(['all', ...CAPTURE_RESOURCE_TYPES] as const).map((type) => {
          const count = result?.counts[type] ?? 0
          const selected = props.resourceTypeFilter === type
          return <button className={`inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-[9px] transition-colors ${selected ? 'border-[#59b8a066] bg-[#59b8a01c] text-[#91d3bf]' : 'border-transparent text-[var(--muted)] hover:border-[var(--border)] hover:bg-white/[.03]'}`} type="button" key={type} onClick={() => props.setResourceTypeFilter(type)}>{CAPTURE_TYPE_LABELS[type]}<span className="font-mono text-[8px] opacity-65">{count}</span></button>
        })}
      </div>
      <div className="min-h-0 flex-1 overflow-auto"><div className="grid h-[30px] min-w-[620px] grid-cols-[70px_65px_78px_minmax(180px,1fr)_60px_70px] items-center border-b border-white/[.07] px-4 text-[9px] text-[#707d8f]"><span>来源</span><span>方法</span><span>类型</span><span>URL</span><span>状态</span><span>耗时</span></div>
        {visibleRows.length ? visibleRows.map((record) => <button className="grid min-h-[34px] w-full min-w-[620px] grid-cols-[70px_65px_78px_minmax(180px,1fr)_60px_70px] items-center border-b border-white/[.04] px-4 text-left text-[9px] hover:bg-white/[.03]" type="button" key={record.id} onClick={() => setSelectedRecordId(record.id)}><span className="text-[var(--muted)]">{record.source === 'chromium' ? 'Chromium' : 'Node'}</span><span className="font-mono text-[#8bbfae]">{record.method}</span><span className="text-[var(--muted)]">{CAPTURE_TYPE_LABELS[record.resourceType]}</span><span className="truncate pr-3 text-[#b8c0cc]">{record.url}</span><span className={record.hasError ? 'text-[#ed8585]' : 'text-[var(--muted)]'}>{record.status ?? (record.hasError ? 'ERR' : record.isWebSocket ? '—' : '…')}</span><span className="font-mono text-[var(--subtle)]">{record.isWebSocket ? '—' : `${record.durationMs} ms`}</span></button>) : <div className="flex h-32 flex-col items-center justify-center gap-2 text-[10px] text-[var(--subtle)]"><Network size={18} className="text-[#5c697a]" /><span>{listError ? '暂时无法加载请求' : total ? '最近保留的记录中没有符合筛选条件的请求' : '等待捕获请求…'}</span></div>}
      </div>
    </Card>
    {selectedRecordId && <CaptureDetailPanel key={selectedRecordId} revision={revision} id={selectedRecordId} onClose={() => setSelectedRecordId(null)} />}
  </div>
}

const CaptureDetailPanel = ({ revision, id, onClose }: { revision: number; id: string; onClose: () => void }) => {
  const [detail, setDetail] = useState<CaptureDetail | null>()
  const [loadError, setLoadError] = useState(false)
  const detailVersion = useRef(0)
  const [detailRefresh, setDetailRefresh] = useState(0)

  useEffect(() => {
    let active = true
    let timer: number
    const isCurrent = () => active && detailRefresh === detailVersion.current
    const refresh = async () => {
      try {
        const next = await window.netTrace.getCaptureDetail(revision, id)
        if (!isCurrent()) return
        setDetail(next)
        setLoadError(false)
        if (next?.kind === 'socket') timer = window.setTimeout(() => void refresh(), CAPTURE_REFRESH_MS)
      } catch {
        if (isCurrent()) setLoadError(true)
      }
    }
    void refresh()
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [revision, id, detailRefresh])

  const clearMessages = async () => {
    if (!await window.netTrace.clearSocketMessages(revision, id)) return false
    detailVersion.current += 1
    setDetail((current) => current?.kind === 'socket' ? { ...current, messages: [] } : current)
    setDetailRefresh(detailVersion.current)
    return true
  }

  const record = detail?.record
  const isSocket = detail?.kind === 'socket'
  return (
    <div className="fixed inset-0 z-20 flex justify-end bg-black/45" onClick={onClose}>
      <aside className="flex h-full w-[min(720px,92vw)] flex-col border-l border-[var(--border)] bg-[#131820] shadow-2xl" onClick={(event) => event.stopPropagation()}>
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--border)] px-5">
          <div>
            <strong className="text-xs">{isSocket ? 'WebSocket 消息' : '请求详情'}</strong>
            {record && <span className="ml-2 text-[10px] text-[var(--muted)]">{record.source === 'chromium' ? 'Chromium' : `Node ${record.processId}`}</span>}
          </div>
          <button className="grid size-7 place-items-center rounded-md text-[var(--muted)] hover:bg-white/5" type="button" aria-label="关闭详情" onClick={onClose}><X size={15} /></button>
        </header>
        <div className="grid gap-4 overflow-auto p-5 text-[10px]">
          {!record ? (
            <p className="text-[var(--muted)]">{loadError ? '无法加载详情' : detail === null ? '此记录已超出保留范围' : '正在加载详情…'}</p>
          ) : (
            <>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  {!isSocket && <div className="mb-1 text-[var(--subtle)]">{record.method} · {record.status ?? 'ERR'} · {record.durationMs} ms</div>}
                  <code className="break-all text-[#8fd0b9]">{record.url}</code>
                </div>
                {isSocket && <ClearCaptureButton label="清空此连接的消息" onClear={clearMessages} />}
              </div>
              {detail?.kind === 'socket' ? (
                <SocketMessages key={detailRefresh} revision={revision} connectionId={id} messages={detail.messages} />
              ) : (
                <>
                  <DetailValue title="请求头" value={record.requestHeaders} emptyLabel="没有请求头" />
                  <DetailValue title={record.method.startsWith('WS ') ? '帧内容' : '请求正文'} value={record.requestBody} emptyLabel={record.method === 'GET' || record.method === 'HEAD' ? '此请求没有正文（GET/HEAD 常见）' : '请求正文未捕获'} />
                  <DetailValue title="响应头" value={record.responseHeaders} emptyLabel="没有响应头" />
                  <DetailValue title="响应正文" value={record.responseBody} emptyLabel="响应没有正文，或采集范围不支持此网络栈" />
                  {record.error && <DetailValue title="错误" value={record.error} />}
                </>
              )}
            </>
          )}
        </div>
      </aside>
    </div>
  )
}
