import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const icon = join(root, 'desktop/icons/AppIcon.icon')
const output = join(root, 'desktop/icons/Assets.car')

if (process.platform !== 'darwin') {
  console.log('Skipping macOS icon compilation: not running on macOS')
  process.exit(0)
}

if (!existsSync(icon)) {
  console.error(`Icon Composer source not found: ${icon}`)
  process.exit(1)
}

const work = mkdtempSync(join(tmpdir(), 'dianwo-macos-icon-'))
try {
  execFileSync(
    'xcrun',
    [
      'actool',
      icon,
      '--compile',
      work,
      '--output-format',
      'human-readable-text',
      '--notices',
      '--warnings',
      '--errors',
      '--output-partial-info-plist',
      join(work, 'partial.plist'),
      '--app-icon',
      'AppIcon',
      '--include-all-app-icons',
      '--enable-on-demand-resources',
      'NO',
      '--development-region',
      'en',
      '--target-device',
      'mac',
      '--minimum-deployment-target',
      '26.0',
      '--platform',
      'macosx',
    ],
    { stdio: 'inherit' }
  )
  copyFileSync(join(work, 'Assets.car'), output)
  console.log(`Wrote ${output}`)
} finally {
  rmSync(work, { recursive: true, force: true })
}
