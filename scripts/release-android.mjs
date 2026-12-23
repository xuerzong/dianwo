import { execFileSync, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const javaExecutable = process.platform === 'win32' ? 'java.exe' : 'java'
const projectRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const androidProjectDir = join(projectRoot, 'desktop', 'gen', 'android')
const signingPropertiesPath = join(androidProjectDir, 'keystore.properties')
const defaultKeystoreFile = 'dianwo-release.keystore'
const defaultKeyAlias = 'dianwo'

const isJavaHome = (dir) => {
  return Boolean(dir) && existsSync(join(dir, 'bin', javaExecutable))
}

const findJavaHomeIn = (base, depth = 0) => {
  if (!base || depth > 2 || !existsSync(base)) {
    return null
  }
  if (isJavaHome(base)) {
    return base
  }
  let entries
  try {
    entries = readdirSync(base, { withFileTypes: true })
  } catch {
    return null
  }
  for (const entry of entries) {
    if (!entry.isDirectory() && !entry.isSymbolicLink()) {
      continue
    }
    const found = findJavaHomeIn(join(base, entry.name), depth + 1)
    if (found) {
      return found
    }
  }
  return null
}

const candidateFromJavaHomeCommand = () => {
  if (process.platform !== 'darwin') {
    return null
  }
  try {
    return execFileSync('/usr/libexec/java_home', ['-v', '17+'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
  } catch {
    return null
  }
}

const candidateFromJavaCommand = () => {
  try {
    const output = execFileSync(javaExecutable, ['-XshowSettings:properties', '-version'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    const match = output.match(/^\s*java\.home\s*=\s*(.+)$/m)
    return match?.[1]?.trim() || null
  } catch {
    return null
  }
}

const resolveJavaHome = () => {
  const candidates = [
    process.env.JAVA_HOME,
    candidateFromJavaHomeCommand(),
    candidateFromJavaCommand(),
    '/Applications/Android Studio.app/Contents/jbr/Contents/Home',
    join(homedir(), 'Applications/Android Studio.app/Contents/jbr/Contents/Home'),
  ]
  for (const candidate of candidates) {
    if (isJavaHome(candidate)) {
      return candidate
    }
  }
  const searchRoots = [
    '/Library/Java/JavaVirtualMachines',
    join(homedir(), 'Library/Java/JavaVirtualMachines'),
    '/opt/homebrew/opt',
    '/usr/local/opt',
  ]
  for (const root of searchRoots) {
    const found = findJavaHomeIn(root)
    if (found) {
      return found
    }
  }
  return null
}

const readSigningProperties = () => {
  if (!existsSync(signingPropertiesPath)) {
    return null
  }
  const values = {}
  for (const line of readFileSync(signingPropertiesPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) {
      continue
    }
    const index = trimmed.indexOf('=')
    if (index <= 0) {
      continue
    }
    values[trimmed.slice(0, index).trim()] = trimmed.slice(index + 1).trim()
  }
  return values
}

const ensureSigningConfig = () => {
  const existing = readSigningProperties()
  const storeFile = existing?.storeFile || defaultKeystoreFile
  const keystorePath = join(androidProjectDir, storeFile)
  const keyAlias = existing?.keyAlias || defaultKeyAlias
  if (existsSync(keystorePath)) {
    if (!existing?.storePassword || !existing?.keyAlias) {
      console.error(
        '检测到已有 Android keystore，但缺少 keystore.properties 配置。请恢复配置或删除 keystore 后重试。'
      )
      process.exit(1)
    }
    console.log(`Using Android keystore: ${keystorePath}`)
    return
  }
  const storePassword = existing?.storePassword || randomBytes(18).toString('base64url')
  const keyPassword = existing?.keyPassword || storePassword
  const keytool = join(javaHome, 'bin', process.platform === 'win32' ? 'keytool.exe' : 'keytool')
  mkdirSync(dirname(keystorePath), { recursive: true })
  console.log(`Generating Android signing keystore: ${keystorePath}`)
  execFileSync(
    keytool,
    [
      '-genkeypair',
      '-keystore',
      keystorePath,
      '-alias',
      keyAlias,
      '-keyalg',
      'RSA',
      '-keysize',
      '2048',
      '-validity',
      '10000',
      '-storetype',
      'PKCS12',
      '-storepass',
      storePassword,
      '-keypass',
      keyPassword,
      '-dname',
      'CN=Dianwo, OU=Dianwo, O=Dianwo, C=CN',
    ],
    { stdio: 'inherit' }
  )
  writeFileSync(
    signingPropertiesPath,
    [
      `storeFile=${storeFile}`,
      `storePassword=${storePassword}`,
      `keyAlias=${keyAlias}`,
      `keyPassword=${keyPassword}`,
      '',
    ].join('\n')
  )
  console.log(`Android signing config written: ${signingPropertiesPath}`)
}

const javaHome = resolveJavaHome()
if (!javaHome) {
  console.error('未找到 Java 运行环境，请安装 JDK 17+ 并配置 JAVA_HOME 后重试。')
  process.exit(1)
}

console.log(`Using JAVA_HOME: ${javaHome}`)
ensureSigningConfig()

const env = {
  ...process.env,
  JAVA_HOME: javaHome,
  PATH: `${join(javaHome, 'bin')}${delimiter}${process.env.PATH ?? ''}`,
}

const args = ['android', 'build', '--apk', '--aab', '--target', 'aarch64', ...process.argv.slice(2)]
const result = spawnSync(process.platform === 'win32' ? 'tauri.cmd' : 'tauri', args, {
  stdio: 'inherit',
  env,
})

if (result.error) {
  console.error(result.error.message)
  process.exit(1)
}

process.exit(result.status ?? 1)
