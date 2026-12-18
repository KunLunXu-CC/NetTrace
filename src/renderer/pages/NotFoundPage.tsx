import { Link } from 'react-router-dom'

export const NotFoundPage = () => <div className="mx-auto grid min-h-full max-w-[640px] place-content-center gap-3 px-8 text-center">
  <p className="m-0 text-[9px] font-semibold tracking-[.13em] text-[#6aa995]">NETTRACE</p>
  <h1 className="m-0 text-xl font-medium text-[#edf0f5]">页面不存在</h1>
  <Link className="text-xs text-[#8fd0b9] hover:underline" to="/">返回概览</Link>
</div>
