import { Card } from '@heroui/react'
import { Play, Square } from 'lucide-react'

export const OverviewPage = (props: {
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
