import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useNavigate, useOutletContext } from 'react-router-dom'
import { FolderKanban, Home } from 'lucide-react'
import type { CaptureResourceType, CaptureStatus } from '../../shared/app-info'
import { OverviewPage } from '../pages/OverviewPage'
import { ProjectPage } from '../pages/ProjectPage'

interface AppShellContext {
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
  revision: number
  resourceTypeFilter: 'all' | CaptureResourceType
  setResourceTypeFilter: (value: 'all' | CaptureResourceType) => void
  filter: string
  setFilter: (value: string) => void
}

const projectName = (path: string): string => path.split(/[\\/]/).filter(Boolean).at(-1) || path

export const AppShellLayout = () => {
  const navigate = useNavigate()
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
  const [filter, setFilter] = useState('')
  const [resourceTypeFilter, setResourceTypeFilter] = useState<'all' | CaptureResourceType>('all')
  const [error, setError] = useState('')
  const { running: captureRunning, cwd: activeCwd, command: activeCommand, devtoolsPort } = capture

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
        if (launchingCapture.current) navigate('/project')
      } else {
        navigate('/')
      }
    }
    const unsubscribeStatus = window.netTrace.onCaptureStatus(applyStatus)
    void window.netTrace.getCaptureStatus().then(applyStatus).catch(() => undefined)
    return () => {
      mounted = false
      unsubscribeStatus()
    }
  }, [navigate])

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

  const context: AppShellContext = {
    capturePending,
    captureRunning,
    projectPath,
    command,
    onProjectPathChange: setProjectPath,
    onCommandChange: setCommand,
    onToggleCapture: () => void toggleCapture(),
    error,
    cliPath,
    cliError,
    activeCwd,
    activeCommand,
    devtoolsPort,
    revision: capture.revision,
    resourceTypeFilter,
    setResourceTypeFilter,
    filter,
    setFilter,
  }

  return (
    <main className="flex h-full min-h-0 w-full flex-col bg-[var(--bg)]">
      {isMacOS && <div className="h-12 shrink-0 [-webkit-app-region:drag]" aria-hidden="true" />}
      <div className="flex min-h-0 flex-1">
        <aside className="flex w-[232px] shrink-0 flex-col border-r border-[var(--border)] bg-[var(--sidebar)] px-[13px] pt-[23px] pb-3 max-[900px]:w-[205px] max-[640px]:w-[59px] max-[640px]:items-center max-[640px]:px-2">
          <nav className="grid gap-[3px] max-[640px]:mt-[35px] max-[640px]:w-full" aria-label="主导航">
            <NavLink to="/" end className={({ isActive }) => `flex h-[37px] w-full items-center gap-[11px] rounded-[7px] px-[10px] text-left text-xs ${isActive ? 'bg-[#59b8a01c] text-[#81d0b9]' : 'text-[var(--muted)] hover:bg-white/[.035]'}`}>
              <Home size={17} /><span className="max-[640px]:hidden">概览</span>
            </NavLink>
            {captureRunning && activeCwd && <NavLink to="/project" className={({ isActive }) => `flex h-[37px] w-full min-w-0 items-center gap-[11px] rounded-[7px] px-[10px] text-left text-xs ${isActive ? 'bg-[#59b8a01c] text-[#81d0b9]' : 'text-[var(--muted)] hover:bg-white/[.035]'}`} title={activeCwd}>
              <FolderKanban size={16} className="shrink-0" /><span className="truncate max-[640px]:hidden">{projectName(activeCwd)}</span><span className="ml-auto size-[6px] shrink-0 rounded-full bg-[#50c99a]" />
            </NavLink>}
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
            <Outlet context={context} />
          </div>
        </section>
      </div>
    </main>
  )
}

export const OverviewRoute = () => {
  const context = useOutletContext<AppShellContext>()
  return <OverviewPage {...context} />
}

export const ProjectRoute = () => {
  const { captureRunning, revision, resourceTypeFilter, setResourceTypeFilter, filter, setFilter } = useOutletContext<AppShellContext>()
  if (!captureRunning) return null
  return <ProjectPage
    key={revision}
    revision={revision}
    resourceTypeFilter={resourceTypeFilter}
    setResourceTypeFilter={setResourceTypeFilter}
    filter={filter}
    setFilter={setFilter}
  />
}
