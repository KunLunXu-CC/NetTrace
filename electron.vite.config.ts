import { resolve } from 'node:path'
import { copyFileSync, mkdirSync, readdirSync } from 'node:fs'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'

const copyCaptureHook = () => {
  const copyAssets = () => {
    const target = resolve('out/main/capture')
    mkdirSync(target, { recursive: true })
    copyFileSync(resolve('src/backend/capture/node-hook.cjs'), resolve(target, 'node-hook.cjs'))
    const cliTarget = resolve(target, 'cli')
    mkdirSync(cliTarget, { recursive: true })
    copyFileSync(resolve('bin/nettrace.cjs'), resolve(cliTarget, 'nettrace.cjs'))
    copyFileSync(resolve('scripts/install-cli.cjs'), resolve(target, 'cli-installer.cjs'))
    copyFileSync(resolve('resources/nettrace.png'), resolve('out/main/nettrace.png'))
  }

  return {
    name: 'copy-capture-hook',
    writeBundle: () => {
      copyAssets()
    },
  }
}

const backendApiEntries = (directory: string): Record<string, string> => {
  const entries: Record<string, string> = {}
  const visit = (currentDirectory: string) => {
    for (const entry of readdirSync(currentDirectory, { withFileTypes: true })) {
      const path = resolve(currentDirectory, entry.name)
      if (entry.isDirectory()) {
        visit(path)
      } else if (entry.isFile() && entry.name === 'api.ts') {
        const name = path.slice(resolve('src/backend/').length + 1, -3).replace(/\\/g, '/')
        entries[name] = path
      }
    }
  }
  visit(directory)
  return entries
}

export default defineConfig({
  main: {
    build: {
      rollupOptions: {
        input: {
          index: resolve('src/backend/main.ts'),
          ...backendApiEntries(resolve('src/backend/services')),
        },
        output: { entryFileNames: '[name].js' },
      },
    },
    plugins: [externalizeDepsPlugin(), copyCaptureHook()],
  },
  preload: {
    build: {
      rollupOptions: {
        input: resolve('src/backend/preload.ts'),
        output: { entryFileNames: 'index.js' },
      },
    },
    plugins: [externalizeDepsPlugin()],
  },
  renderer: {
    resolve: {
      alias: {
        '@renderer': resolve('src/renderer'),
        '@shared': resolve('src/shared'),
      },
    },
    plugins: [react(), tailwindcss()],
  },
})
