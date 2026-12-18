let cliPath: string | undefined
let cliError: string | undefined

export const setCliCommandStatus = (path: string | undefined, error: string | undefined): void => {
  cliPath = path
  cliError = error
}

export const getCliCommandStatus = (): { cliPath?: string; cliError?: string } => ({ cliPath, cliError })
