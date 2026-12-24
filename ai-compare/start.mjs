import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { execFile } from 'node:child_process'
import { startServer } from './server.mjs'

const config = fileURLToPath(new URL('./.env', import.meta.url))
if (existsSync(config)) process.loadEnvFile(config)
try {
  const { server, url } = await startServer({ env: process.env, port: 48127 })
  console.log(
    '\nAI-Compare 已启动，请在本机浏览器打开 ' +
      url +
      '\n本窗口关闭后，本次填写的临时密钥将失效。按 Ctrl+C 退出。',
  )
  if (process.argv.includes('--open')) {
    if (process.platform === 'win32')
      execFile('rundll32.exe', ['url.dll,FileProtocolHandler', url], { windowsHide: true }, () => {})
    else execFile(process.platform === 'darwin' ? 'open' : 'xdg-open', [url], () => {})
  }
  process.on('SIGINT', () => {
    server.close()
    server.closeAllConnections()
  })
} catch (error) {
  console.error(
    error.code === 'EADDRINUSE'
      ? '端口 48127 已被占用。请检查是否已启动 AI-Compare，关闭旧窗口后再试。'
      : '无法启动，请检查 Node.js 版本和 .env 配置。',
  )
  process.exitCode = 1
}
