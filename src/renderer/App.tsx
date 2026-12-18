import { useEffect, useMemo, useState } from 'react'
import { Card } from '@heroui/react'
import { FolderKanban, Home, Network, Play, Search, Square, X } from 'lucide-react'
import type { CaptureRecord } from '../shared/app-info'
import { CAPTURE_RESOURCE_TYPES, CAPTURE_TYPE_LABELS, getCaptureResourceType } from '../shared/capture-type'
import { DetailValue } from './components/DetailValue'

type ActiveView = 'overview' | 'project'
interface ProjectEntry { path: string; name: string }

const projectName = (path: string): string => {
  return path.split(/[\\/]/).filter(Boolean).at(-1) || path
}

export const App = () => {
  const [activeView, setActiveView] = useState<ActiveView>('overview')
  const [activeProjectPath, setActiveProjectPath] = useState<string>()
  const [isMacOS, setIsMacOS] = useState(false)
  const [appVersion, setAppVersion] = useState('')
  const [cliPath, setCliPath] = useState<string>()
  const [cliError, setCliError] = useState<string>()
  const [projectPath, setProjectPath] = useState('')
  const [command, setCommand] = useState('')
  const [captureRunning, setCaptureRunning] = useState(false)
  const [devtoolsPort, setDevtoolsPort] = useState<number | undefined>()
  const [activeCwd, setActiveCwd] = useState<string | undefined>()
  const [activeCommand, setActiveCommand] = useState<string | undefined>()
  const [records, setRecords] = useState<CaptureRecord[]>([])
  const [projects, setProjects] = useState<ProjectEntry[]>([])
  const [selectedRecord, setSelectedRecord] = useState<CaptureRecord | null>(null)
  const [filter, setFilter] = useState('')
  const [resourceTypeFilter, setResourceTypeFilter] = useState<'all' | ReturnType<typeof getCaptureResourceType>>('all')
  const [error, setError] = useState('')

  useEffect(() => {
    void window.netTrace.getInfo().then((info) => {
      setAppVersion(info.version)
      setIsMacOS(info.platform === 'darwin')
      setCliPath(info.cliPath)
      setCliError(info.cliError)
    }).catch(() => undefined)
    return window.netTrace.onCaptureRecord((record) => {
      setRecords((items) => [...items.slice(-9999), record])
    })
  }, [])

  useEffect(() => {
    setProjects((items) => {
      const known = new Map(items.map((item) => [item.path, item]))
      for (const record of records) {
        if (record.projectPath) known.set(record.projectPath, { path: record.projectPath, name: projectName(record.projectPath) })
      }
      return [...known.values()]
    })
  }, [records])

  useEffect(() => {
    const updateStatus = (includeRecords: boolean) => void window.netTrace.getCaptureStatus(includeRecords).then((status) => {
      setCaptureRunning(status.running)
      setDevtoolsPort(status.devtoolsPort)
      setActiveCwd(status.cwd)
      setActiveCommand(status.command)
      if (status.running && status.cwd) {
        setProjectPath(status.cwd)
        setCommand(status.command ?? '')
        setActiveProjectPath(status.cwd)
        setProjects((items) => items.some((item) => item.path === status.cwd)
          ? items
          : [...items, { path: status.cwd!, name: projectName(status.cwd!) }])
      }
      if (includeRecords) {
        setRecords((current) => {
          const recordsById = new Map(status.records.map((record) => [record.id, record]))
          for (const record of current) recordsById.set(record.id, record)
          const merged = [...recordsById.values()].sort((left, right) => Date.parse(left.timestamp) - Date.parse(right.timestamp)).slice(-10_000)
          const knownProjects = new Map(projects.map((item) => [item.path, item]))
          for (const record of merged) if (record.projectPath) knownProjects.set(record.projectPath, { path: record.projectPath, name: projectName(record.projectPath) })
          if (status.cwd) knownProjects.set(status.cwd, { path: status.cwd, name: projectName(status.cwd) })
          setProjects([...knownProjects.values()])
          return merged
        })
      }
    }).catch(() => undefined)
    updateStatus(true)
    const timer = window.setInterval(() => updateStatus(false), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const toggleCapture = async () => {
    setError('')
    if (captureRunning) {
      try {
        await window.netTrace.stopCapture()
        setCaptureRunning(false)
        setDevtoolsPort(undefined)
      } catch (captureError) {
        setError(captureError instanceof Error ? captureError.message : String(captureError))
      }
      return
    }
    try {
      setSelectedRecord(null)
      const result = await window.netTrace.startCapture({ cwd: projectPath, command, captureBodies: true })
      setCaptureRunning(true)
      setDevtoolsPort(result.devtoolsPort)
      setActiveCwd(projectPath)
      setActiveCommand(command)
      setActiveProjectPath(projectPath)
      setActiveView('project')
      setProjects((items) => items.some((item) => item.path === projectPath)
        ? items
        : [...items, { path: projectPath, name: projectName(projectPath) }])
    } catch (captureError) {
      setError(captureError instanceof Error ? captureError.message : String(captureError))
    }
  }

  const projectRecords = useMemo(() => records.filter((record) => record.projectPath === activeProjectPath), [records, activeProjectPath])
  const visibleRecords = projectRecords.filter((record) => {
    const matchesText = `${record.method} ${record.url}`.toLowerCase().includes(filter.toLowerCase())
    const matchesType = resourceTypeFilter === 'all' || getCaptureResourceType(record) === resourceTypeFilter
    return matchesText && matchesType
  })
  return (
    <main className="flex h-full min-h-0 w-full flex-col bg-[var(--bg)]">
      {isMacOS && <div className="h-12 shrink-0 [-webkit-app-region:drag]" aria-hidden="true" />}
      <div className="flex min-h-0 flex-1">
      <aside className="flex w-[232px] shrink-0 flex-col border-r border-[var(--border)] bg-[var(--sidebar)] px-[13px] pt-[23px] pb-3 max-[900px]:w-[205px] max-[640px]:w-[59px] max-[640px]:items-center max-[640px]:px-2">
        <nav className="grid gap-[3px] max-[640px]:mt-[35px] max-[640px]:w-full" aria-label="主导航">
          <button className={`flex h-[37px] w-full items-center gap-[11px] rounded-[7px] px-[10px] text-left text-xs ${activeView === 'overview' ? 'bg-[#59b8a01c] text-[#81d0b9]' : 'text-[var(--muted)] hover:bg-white/[.035]'}`} type="button" onClick={() => setActiveView('overview')}><Home size={17} /><span className="max-[640px]:hidden">概览</span></button>
          {projects.map((project) => <button className={`flex h-[37px] w-full min-w-0 items-center gap-[11px] rounded-[7px] px-[10px] text-left text-xs ${activeView === 'project' && activeProjectPath === project.path ? 'bg-[#59b8a01c] text-[#81d0b9]' : 'text-[var(--muted)] hover:bg-white/[.035]'}`} type="button" key={project.path} title={project.path} onClick={() => { setActiveProjectPath(project.path); setActiveView('project') }}><FolderKanban size={16} className="shrink-0" /><span className="truncate max-[640px]:hidden">{project.name}</span><span className={`ml-auto size-[6px] shrink-0 rounded-full ${captureRunning && activeCwd === project.path ? 'bg-[#50c99a]' : 'bg-[#647183]'}`} /></button>)}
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
          {activeView === 'overview' ? <OverviewPage
            projects={projects}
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
            records={projectRecords}
            visibleRecords={visibleRecords}
            resourceTypeFilter={resourceTypeFilter}
            setResourceTypeFilter={setResourceTypeFilter}
            filter={filter}
            setFilter={setFilter}
            selectedRecord={selectedRecord}
            setSelectedRecord={setSelectedRecord}
            captureRunning={captureRunning && activeCwd === activeProjectPath}
            error={error}
          />}
        </div>
      </section>
      </div>
    </main>
  )
}

const OverviewPage = (props: {
  projects: ProjectEntry[]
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
      <button className={`inline-flex h-[34px] w-fit items-center gap-2 rounded-[7px] border px-[13px] text-[10px] font-medium ${props.captureRunning ? 'border-[#ec696944] bg-[#ec69691a] text-[#ef9a9a]' : 'border-[#59b8a040] bg-[#59b8a01a] text-[#8bceb9]'}`} type="button" onClick={props.onToggleCapture}>{props.captureRunning ? <><Square size={12} />停止项目</> : <><Play size={12} />接入项目</>}</button>
      <div className="rounded-md border border-[var(--border)] bg-[#10141b] p-3 text-[10px] leading-relaxed text-[var(--muted)]"><p className="m-0">或在项目目录终端运行：</p><code className="mt-1 block text-[#8fd0b9]">nettrace run -- pnpm dev</code><code className="mt-1 block text-[#8fd0b9]">nettrace run -- npm run dev</code></div>
      {props.error && <p className="m-0 text-[10px] text-[#ef8989]">{props.error}</p>}
      {props.cliError ? <p className="m-0 text-[10px] text-[#ef8989]">CLI 安装提示：{props.cliError}</p> : props.cliPath && <p className="m-0 break-all text-[9px] text-[var(--subtle)]">CLI 路径：{props.cliPath}</p>}
      {props.captureRunning && <p className="m-0 truncate text-[9px] text-[var(--subtle)]" title={`${props.activeCwd ?? ''} · ${props.activeCommand ?? ''}`}>运行中：{props.activeCwd} · <code>{props.activeCommand}</code> · CDP {props.devtoolsPort ?? '等待应用接入'}</p>}
    </Card>
    <Card className="!mt-4 !gap-3 !rounded-[9px] !border !border-[var(--border)] !bg-[#161c25d1] !p-5">
      <h2 className="m-0 text-[12px] font-medium text-[#dce1e8]">采集说明</h2>
      <p className="m-0 text-[10px] leading-relaxed text-[var(--muted)]">目前覆盖 Node.js HTTP、HTTPS、fetch，以及 Electron Chromium 请求和 WebSocket。非 Node 网络栈和 HTTP/2 不保证覆盖。</p>
      <p className="m-0 text-[10px] leading-relaxed text-[var(--muted)]">请求头与正文保留原始值，包含 Cookie、Authorization 等凭证；每条正文最多保留 5 MB，二进制以 Base64 显示。记录仅保存在内存，最多 10,000 条，退出后清空。</p>
      <p className="m-0 text-[10px] leading-relaxed text-[var(--muted)]">NetTrace 一次运行一个采集进程。停止项目后，该项目仍保留在左侧，已捕获请求可继续查看。</p>
    </Card>
    {props.projects.length > 0 && <p className="mt-5 text-[9px] text-[var(--subtle)]">已接入 {props.projects.length} 个项目，可从左侧切换查看请求。</p>}
  </div>
}

const ProjectPage = (props: {
  records: CaptureRecord[]
  visibleRecords: CaptureRecord[]
  resourceTypeFilter: 'all' | ReturnType<typeof getCaptureResourceType>
  setResourceTypeFilter: (value: 'all' | ReturnType<typeof getCaptureResourceType>) => void
  filter: string
  setFilter: (value: string) => void
  selectedRecord: CaptureRecord | null
  setSelectedRecord: (record: CaptureRecord | null) => void
  captureRunning: boolean
  error: string
}) => {
  return <div className="flex h-full min-h-0 flex-col px-5 py-5">
    <Card className="flex min-h-0 flex-1 !gap-0 !overflow-hidden !rounded-[9px] !border !border-[var(--border)] !bg-[#161c25d1]">
      <div className="flex min-h-[50px] shrink-0 items-center justify-between gap-4 px-4 py-2"><div><h2 className="m-0 text-[11px] font-medium text-[#dce1e8]">网络请求</h2><p className="mt-1 text-[9px] text-[var(--subtle)]">{props.records.length} 条请求 · Node、Chromium 与 WebSocket</p></div><label className="flex h-7 items-center gap-1.5 rounded-md border border-[var(--border)] px-2 text-[var(--muted)]"><Search size={12} /><input className="w-40 bg-transparent text-[10px] outline-none placeholder:text-[var(--subtle)]" placeholder="筛选 URL 或方法" value={props.filter} onChange={(event) => props.setFilter(event.target.value)} /></label></div>
      <div className="flex shrink-0 gap-1 overflow-x-auto border-y border-white/[.07] px-3 py-2">
        {(['all', ...CAPTURE_RESOURCE_TYPES] as const).map((type) => {
          const count = type === 'all' ? props.records.length : props.records.filter((record) => getCaptureResourceType(record) === type).length
          const selected = props.resourceTypeFilter === type
          return <button className={`inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-[9px] transition-colors ${selected ? 'border-[#59b8a066] bg-[#59b8a01c] text-[#91d3bf]' : 'border-transparent text-[var(--muted)] hover:border-[var(--border)] hover:bg-white/[.03]'}`} type="button" key={type} onClick={() => props.setResourceTypeFilter(type)}>{CAPTURE_TYPE_LABELS[type]}<span className="font-mono text-[8px] opacity-65">{count}</span></button>
        })}
      </div>
      <div className="min-h-0 flex-1 overflow-auto"><div className="grid h-[30px] min-w-[620px] grid-cols-[70px_65px_78px_minmax(180px,1fr)_60px_70px] items-center border-b border-white/[.07] px-4 text-[9px] text-[#707d8f]"><span>来源</span><span>方法</span><span>类型</span><span>URL</span><span>状态</span><span>耗时</span></div>
        {props.visibleRecords.length ? props.visibleRecords.slice().reverse().map((record) => <button className="grid min-h-[34px] w-full min-w-[620px] grid-cols-[70px_65px_78px_minmax(180px,1fr)_60px_70px] items-center border-b border-white/[.04] px-4 text-left text-[9px] hover:bg-white/[.03]" type="button" key={record.id} onClick={() => props.setSelectedRecord(record)}><span className="text-[var(--muted)]">{record.source === 'chromium' ? 'Chromium' : 'Node'}</span><span className="font-mono text-[#8bbfae]">{record.method}</span><span className="text-[var(--muted)]">{CAPTURE_TYPE_LABELS[getCaptureResourceType(record)]}</span><span className="truncate pr-3 text-[#b8c0cc]">{record.url}</span><span className={record.error ? 'text-[#ed8585]' : 'text-[var(--muted)]'}>{record.status ?? (record.error ? 'ERR' : '…')}</span><span className="font-mono text-[var(--subtle)]">{record.durationMs} ms</span></button>) : <div className="flex h-32 flex-col items-center justify-center gap-2 text-[10px] text-[var(--subtle)]"><Network size={18} className="text-[#5c697a]" /><span>{props.records.length ? '没有符合筛选条件的请求' : props.captureRunning ? '等待捕获请求…' : '此项目还没有请求记录'}</span>{props.error && <span className="text-[#ef8989]">{props.error}</span>}</div>}
      </div>
    </Card>
    {props.selectedRecord && <div className="fixed inset-0 z-20 flex justify-end bg-black/45" onClick={() => props.setSelectedRecord(null)}><aside className="flex h-full w-[min(720px,92vw)] flex-col border-l border-[var(--border)] bg-[#131820] shadow-2xl" onClick={(event) => event.stopPropagation()}><header className="flex h-14 items-center justify-between border-b border-[var(--border)] px-5"><div><strong className="text-xs">请求详情</strong><span className="ml-2 text-[10px] text-[var(--muted)]">{props.selectedRecord.source === 'chromium' ? 'Chromium' : `Node ${props.selectedRecord.processId}`}</span></div><button className="grid size-7 place-items-center rounded-md text-[var(--muted)] hover:bg-white/5" type="button" onClick={() => props.setSelectedRecord(null)}><X size={15} /></button></header><div className="grid gap-4 overflow-auto p-5 text-[10px]"><div><div className="mb-1 text-[var(--subtle)]">{props.selectedRecord.method} · {props.selectedRecord.status ?? 'ERR'} · {props.selectedRecord.durationMs} ms</div><code className="break-all text-[#8fd0b9]">{props.selectedRecord.url}</code></div><DetailValue title="请求头" value={props.selectedRecord.requestHeaders} emptyLabel="没有请求头" /><DetailValue title={props.selectedRecord.method.startsWith('WS ') ? '帧内容' : '请求正文'} value={props.selectedRecord.requestBody} emptyLabel={props.selectedRecord.method === 'GET' || props.selectedRecord.method === 'HEAD' ? '此请求没有正文（GET/HEAD 常见）' : '请求正文未捕获'} /><DetailValue title="响应头" value={props.selectedRecord.responseHeaders} emptyLabel="没有响应头" /><DetailValue title="响应正文" value={props.selectedRecord.responseBody} emptyLabel="响应没有正文，或采集范围不支持此网络栈" />{props.selectedRecord.error && <DetailValue title="错误" value={props.selectedRecord.error} />}</div></aside></div>}
  </div>
}
