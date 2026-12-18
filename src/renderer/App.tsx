import { useEffect, useRef, useState } from 'react'
import { Card } from '@heroui/react'
import { FolderKanban, Home, Network, Play, Search, Square, Trash2, X } from 'lucide-react'
import type { CaptureDetail, CaptureList, CaptureResourceType, CaptureStatus } from '../shared/app-info'
import { CAPTURE_RESOURCE_TYPES, CAPTURE_TYPE_LABELS } from '../shared/capture-type'
import { DetailValue } from './components/DetailValue'
import { SocketMessages } from './components/SocketMessages'

type ActiveView = 'overview' | 'project'

const CAPTURE_REFRESH_MS = 500

const projectName = (path: string): string => {
  return path.split(/[\\/]/).filter(Boolean).at(-1) || path
}

export const App = () => {
  const [activeView, setActiveView] = useState<ActiveView>('overview')
  const [isMacOS, setIsMacOS] = useState(false)
  const [appVersion, setAppVersion] = useState('')
  const [cliPath, setCliPath] = useState<string>()
  const [cliError, setCliError] = useState<string>()
  const [projectPath, setProjectPath] = useState('')
  const [command, setCommand] = useState('')
  const [capture, setCapture] = useState<CaptureStatus>({ revision: -1, running: false })
  const captureRevision = useRef(-1)
  const launchingCapture = useRef(false)
  const [capturePending, setCapturePending] = useState(false)
  const { running: captureRunning, cwd: activeCwd, command: activeCommand, devtoolsPort } = capture
  const [filter, setFilter] = useState('')
  const [resourceTypeFilter, setResourceTypeFilter] = useState<'all' | CaptureResourceType>('all')
  const [error, setError] = useState('')

  useEffect(() => {
    void window.netTrace.getInfo().then((info) => {
      setAppVersion(info.version)
      setIsMacOS(info.platform === 'darwin')
      setCliPath(info.cliPath)
      setCliError(info.cliError)
    }).catch(() => undefined)
  }, [])

  useEffect(() => {
    let mounted = true
    const applyStatus = (status: CaptureStatus) => {
      if (!mounted || status.revision <= captureRevision.current) return
      captureRevision.current = status.revision
      setCapture(status)
      setFilter('')
      setResourceTypeFilter('all')
      if (status.running && status.cwd) {
        setProjectPath(status.cwd)
        setCommand(status.command ?? '')
        if (launchingCapture.current) setActiveView('project')
      } else {
        setActiveView('overview')
      }
    }
    const unsubscribeStatus = window.netTrace.onCaptureStatus(applyStatus)
    void window.netTrace.getCaptureStatus().then(applyStatus).catch(() => undefined)
    return () => {
      mounted = false
      unsubscribeStatus()
    }
  }, [])

  const toggleCapture = async () => {
    setError('')
    setCapturePending(true)
    try {
      if (captureRunning) {
        await window.netTrace.stopCapture()
      } else {
        launchingCapture.current = true
        await window.netTrace.startCapture({ cwd: projectPath, command, captureBodies: true })
      }
    } catch (captureError) {
      setError(captureError instanceof Error ? captureError.message : String(captureError))
    } finally {
      launchingCapture.current = false
      setCapturePending(false)
    }
  }

  const showProject = activeView === 'project' && captureRunning
  return (
    <main className="flex h-full min-h-0 w-full flex-col bg-[var(--bg)]">
      {isMacOS && <div className="h-12 shrink-0 [-webkit-app-region:drag]" aria-hidden="true" />}
      <div className="flex min-h-0 flex-1">
      <aside className="flex w-[232px] shrink-0 flex-col border-r border-[var(--border)] bg-[var(--sidebar)] px-[13px] pt-[23px] pb-3 max-[900px]:w-[205px] max-[640px]:w-[59px] max-[640px]:items-center max-[640px]:px-2">
        <nav className="grid gap-[3px] max-[640px]:mt-[35px] max-[640px]:w-full" aria-label="主导航">
          <button className={`flex h-[37px] w-full items-center gap-[11px] rounded-[7px] px-[10px] text-left text-xs ${!showProject ? 'bg-[#59b8a01c] text-[#81d0b9]' : 'text-[var(--muted)] hover:bg-white/[.035]'}`} type="button" onClick={() => setActiveView('overview')}><Home size={17} /><span className="max-[640px]:hidden">概览</span></button>
          {captureRunning && activeCwd && <button className={`flex h-[37px] w-full min-w-0 items-center gap-[11px] rounded-[7px] px-[10px] text-left text-xs ${showProject ? 'bg-[#59b8a01c] text-[#81d0b9]' : 'text-[var(--muted)] hover:bg-white/[.035]'}`} type="button" title={activeCwd} onClick={() => setActiveView('project')}><FolderKanban size={16} className="shrink-0" /><span className="truncate max-[640px]:hidden">{projectName(activeCwd)}</span><span className="ml-auto size-[6px] shrink-0 rounded-full bg-[#50c99a]" /></button>}
        </nav>

        <div className="flex-1" />
        <div className="grid gap-3">
          <div className="flex min-w-0 items-center gap-[9px] border-t border-[var(--border)] px-[7px] pt-3 max-[640px]:justify-center max-[640px]:border-0 max-[640px]:px-0">
            <div className="grid size-7 shrink-0 place-items-center rounded-lg border border-[#59b8a033] bg-[#59b8a017] text-[9px] font-bold text-[#82cdb8]">NT</div>
            <div className="grid min-w-0 flex-1 gap-[3px] max-[640px]:hidden"><strong className="overflow-hidden text-ellipsis whitespace-nowrap text-[10px] font-medium text-[#c6ccd5]">本地工作区</strong><span className="text-[9px] text-[var(--subtle)]">{appVersion ? `NetTrace ${appVersion}` : 'NetTrace'}</span></div>
          </div>
        </div>
      </aside>

      <section className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-auto overscroll-contain">
          {!showProject ? <OverviewPage
            capturePending={capturePending}
            captureRunning={captureRunning}
            projectPath={projectPath}
            command={command}
            onProjectPathChange={setProjectPath}
            onCommandChange={setCommand}
            onToggleCapture={() => void toggleCapture()}
            error={error}
            cliPath={cliPath}
            cliError={cliError}
            activeCwd={activeCwd}
            activeCommand={activeCommand}
            devtoolsPort={devtoolsPort}
          /> : <ProjectPage
            key={capture.revision}
            revision={capture.revision}
            resourceTypeFilter={resourceTypeFilter}
            setResourceTypeFilter={setResourceTypeFilter}
            filter={filter}
            setFilter={setFilter}
          />}
        </div>
      </section>
      </div>
    </main>
  )
}

const OverviewPage = (props: {
  capturePending: boolean
  captureRunning: boolean
  projectPath: string
  command: string
  onProjectPathChange: (value: string) => void
  onCommandChange: (value: string) => void
  onToggleCapture: () => void
  error: string
  cliPath?: string
  cliError?: string
  activeCwd?: string
  activeCommand?: string
  devtoolsPort?: number
}) => {
  return <div className="mx-auto w-full max-w-[1080px] px-10 py-10 max-[640px]:px-4">
    <div className="mb-8"><div className="mb-2 text-[9px] font-semibold tracking-[.13em] text-[#6aa995]">LOCAL NETWORK INSPECTOR</div><h1 className="m-0 text-[25px] font-medium tracking-tight text-[#edf0f5]">接入项目</h1><p className="mt-2 text-[11px] text-[var(--muted)]">通过 NetTrace 启动项目后，请求会按项目分别显示在左侧。</p></div>
    <Card className="!gap-4 !rounded-[9px] !border !border-[var(--border)] !bg-[#161c25d1] !p-5">
      <div className="grid grid-cols-[minmax(180px,1fr)_minmax(240px,2fr)] gap-3 max-[640px]:grid-cols-1">
        <label className="grid gap-1.5 text-[10px] text-[var(--muted)]">项目目录<input className="h-9 min-w-0 rounded-md border border-[var(--border)] bg-[#10141b] px-2.5 text-[11px] text-[var(--text)] outline-none focus:border-[#59b8a077]" placeholder="例如 /Users/me/project" value={props.projectPath} onChange={(event) => props.onProjectPathChange(event.target.value)} disabled={props.captureRunning} /></label>
        <label className="grid gap-1.5 text-[10px] text-[var(--muted)]">启动命令<input className="h-9 min-w-0 rounded-md border border-[var(--border)] bg-[#10141b] px-2.5 font-mono text-[11px] text-[var(--text)] outline-none focus:border-[#59b8a077]" placeholder="例如 pnpm dev" value={props.command} onChange={(event) => props.onCommandChange(event.target.value)} disabled={props.captureRunning} /></label>
      </div>
      <button className={`inline-flex h-[34px] w-fit items-center gap-2 rounded-[7px] border px-[13px] text-[10px] font-medium ${props.captureRunning ? 'border-[#ec696944] bg-[#ec69691a] text-[#ef9a9a]' : 'border-[#59b8a040] bg-[#59b8a01a] text-[#8bceb9]'}`} type="button" disabled={props.capturePending} onClick={props.onToggleCapture}>{props.captureRunning ? <><Square size={12} />停止项目</> : <><Play size={12} />接入项目</>}</button>
      <div className="rounded-md border border-[var(--border)] bg-[#10141b] p-3 text-[10px] leading-relaxed text-[var(--muted)]"><p className="m-0">或在项目目录终端运行：</p><code className="mt-1 block text-[#8fd0b9]">nettrace run -- pnpm dev</code><code className="mt-1 block text-[#8fd0b9]">nettrace run -- npm run dev</code></div>
      {props.error && <p className="m-0 text-[10px] text-[#ef8989]">{props.error}</p>}
      {props.cliError ? <p className="m-0 text-[10px] text-[#ef8989]">CLI 安装提示：{props.cliError}</p> : props.cliPath && <p className="m-0 break-all text-[9px] text-[var(--subtle)]">CLI 路径：{props.cliPath}</p>}
      {props.captureRunning && <p className="m-0 truncate text-[9px] text-[var(--subtle)]" title={`${props.activeCwd ?? ''} · ${props.activeCommand ?? ''}`}>运行中：{props.activeCwd} · <code>{props.activeCommand}</code> · CDP {props.devtoolsPort ?? '等待应用接入'}</p>}
    </Card>
    <Card className="!mt-4 !gap-3 !rounded-[9px] !border !border-[var(--border)] !bg-[#161c25d1] !p-5">
      <h2 className="m-0 text-[12px] font-medium text-[#dce1e8]">采集说明</h2>
      <p className="m-0 text-[10px] leading-relaxed text-[var(--muted)]">目前覆盖 Node.js HTTP、HTTPS、fetch，以及 Electron Chromium 请求和 WebSocket。非 Node 网络栈和 HTTP/2 不保证覆盖。</p>
      <p className="m-0 text-[10px] leading-relaxed text-[var(--muted)]">请求头与正文保留原始值，包含 Cookie、Authorization 等凭证；每条正文最多保留 5 MB，二进制以 Base64 显示。监控期间每种资源类型保留最新 2,000 条采集记录，各分类和「全部」列表均最多显示最新 200 条，停止监控时清空。</p>
      <p className="m-0 text-[10px] leading-relaxed text-[var(--muted)]">NetTrace 一次监控一个项目。</p>
    </Card>
  </div>
}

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

const ProjectPage = (props: {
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
