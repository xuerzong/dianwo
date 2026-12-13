import { execSync } from 'node:child_process'

const run = (command) => {
  try {
    execSync(command, { stdio: 'ignore' })
  } catch {
    // Ignore: the process may not exist.
  }
}

if (process.platform === 'win32') {
  try {
    const output = execSync('netstat -ano | findstr :1420', { encoding: 'utf8' })
    const pids = new Set(
      output
        .split(/\r?\n/)
        .map((line) => line.trim().split(/\s+/).at(-1))
        .filter((pid) => pid && /^\d+$/.test(pid))
    )
    for (const pid of pids) run(`taskkill /F /PID ${pid}`)
  } catch {
    // No listener.
  }
  run('taskkill /F /IM dianwo-desktop.exe')
} else {
  try {
    const pids = execSync('lsof -ti tcp:1420', { encoding: 'utf8' })
      .split(/\r?\n/)
      .map((value) => value.trim())
      .filter(Boolean)
    if (pids.length > 0) run(`kill ${pids.join(' ')}`)
  } catch {
    // No listener.
  }
  run("pkill -f 'dianwo-desktop/node_modules/.bin/vite'")
  run("pkill -f 'target/debug/dianwo-desktop'")
  run("pkill -f 'api/.venv/bin/python -m app'")
}

console.log('已停止本地开发进程。')
