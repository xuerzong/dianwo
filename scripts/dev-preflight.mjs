import { execSync } from 'node:child_process'

const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)

const stopStaleDevApp = () => {
  if (process.platform === 'win32') {
    try {
      execSync('tasklist /FI "IMAGENAME eq dianwo-desktop.exe" | findstr dianwo-desktop', {
        stdio: 'ignore',
      })
      console.error('[dev] 检测到旧的 Dianwo 开发实例，正在关闭…')
      execSync('taskkill /F /IM dianwo-desktop.exe', { stdio: 'ignore' })
      sleep(600)
    } catch {
      // No stale app.
    }
    return
  }

  try {
    const rows = execSync('ps -axo pid=,command=', { encoding: 'utf8' }).split(/\r?\n/)
    const pids = []
    for (const row of rows) {
      const match = row.trim().match(/^(\d+)\s+(.+)$/)
      if (!match) continue
      const [, pid, command] = match
      if (command.endsWith('target/debug/dianwo-desktop')) pids.push(pid)
    }
    if (pids.length > 0) {
      console.error('[dev] 检测到旧的 Dianwo 开发实例，正在关闭…')
      execSync(`kill ${pids.join(' ')}`)
      sleep(600)
    }
  } catch {
    // Ignore: process list is unavailable.
  }
}

const url = 'http://localhost:1420/'

try {
  const response = await fetch(url, { signal: AbortSignal.timeout(800) })
  if (response.ok || response.status > 0) {
    console.error('')
    console.error('[dev] 端口 1420 已被占用，通常是因为上一个 Dev 实例还在运行。')
    console.error('[dev] 请先关闭旧的 Dianwo 开发窗口，或执行：npm run dev:stop')
    console.error('')
    process.exit(1)
  }
} catch {
  // Port is free (or the old server is not responding); continue.
}

// A previous dev app can survive even after Vite stops. The Tauri single-instance
// plugin would then make the next dev app exit immediately, so close it first.
stopStaleDevApp()
