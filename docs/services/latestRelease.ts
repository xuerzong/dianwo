import latestReleaseJson from '@/public/latest.json'
import { DEFAULT_RELEASE_CDN_URL, DEFAULT_REPOSITORY_URL } from '@dianwo.co/constants'

export interface LatestReleasePlatform {
  signature: string
  url: string
}

export interface LatestReleaseAsset {
  name: string
  size: number
  url: string
}

export interface LatestReleaseAssetRow extends LatestReleaseAsset {
  platform: string
  arch: string
  detail?: string
  order: number
}

export interface LatestRelease {
  version: string
  notes?: string
  pub_date?: string
  platforms: Record<string, LatestReleasePlatform>
  assets: LatestReleaseAsset[]
}

export const repositoryUrl = DEFAULT_REPOSITORY_URL
export const releasesUrl = `${repositoryUrl}/releases/latest`
export const releaseCdnBaseUrl = DEFAULT_RELEASE_CDN_URL

export const getCdnAssetUrl = (name: string): string => {
  return `${releaseCdnBaseUrl}/${encodeURIComponent(name)}`
}

const isRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === 'object' && value !== null
}

export const formatReleaseVersion = (version: string): string => {
  return version.startsWith('v') ? version : `v${version}`
}

export const getReleaseUrl = (
  release: LatestRelease | undefined,
  platform: 'darwin-aarch64' | 'windows-x86_64' | 'android-arm64' | 'chrome-extension'
): string => {
  if (release) {
    if (platform === 'darwin-aarch64') {
      const installer = release.assets.find((asset) => {
        return asset.name.toLowerCase().endsWith('.dmg')
      })
      if (installer) {
        return installer.url
      }
    } else if (platform === 'windows-x86_64') {
      const installer = release.assets.find((asset) => {
        const name = asset.name.toLowerCase()
        return name.endsWith('.exe') || name.endsWith('.msi')
      })
      if (installer) {
        return installer.url
      }
    } else if (platform === 'android-arm64') {
      const installer = release.assets.find((asset) => {
        return asset.name.toLowerCase().endsWith('.apk')
      })
      if (installer) {
        return installer.url
      }
    } else {
      const installer = release.assets.find((asset) => {
        return asset.name.toLowerCase().endsWith('.zip')
      })
      if (installer) {
        return installer.url
      }
    }
    const platformUrl = release.platforms[platform]?.url
    if (platformUrl) {
      return platformUrl
    }
  }
  return releasesUrl
}

const parseReleaseAssets = (value: unknown): LatestReleaseAsset[] => {
  if (!Array.isArray(value)) {
    return []
  }
  const assets: LatestReleaseAsset[] = []
  value.forEach((item) => {
    if (!isRecord(item)) {
      return
    }
    if (
      typeof item.name !== 'string' ||
      typeof item.size !== 'number' ||
      typeof item.url !== 'string'
    ) {
      return
    }
    assets.push({
      name: item.name,
      size: item.size,
      url: item.url,
    })
  })
  return assets
}

const parseLatestRelease = (data: unknown): LatestRelease => {
  if (!isRecord(data)) {
    throw new Error('版本信息格式不正确')
  }
  if (typeof data.version !== 'string' || !isRecord(data.platforms)) {
    throw new Error('版本信息缺少必要字段')
  }
  return {
    version: data.version,
    notes: typeof data.notes === 'string' ? data.notes : undefined,
    pub_date: typeof data.pub_date === 'string' ? data.pub_date : undefined,
    platforms: data.platforms as Record<string, LatestReleasePlatform>,
    assets: parseReleaseAssets(data.assets),
  }
}

const createFallbackAssets = (version: string): LatestReleaseAsset[] => {
  const normalized = version.replace(/^v/, '')
  const names = [
    `Dianwo_${normalized}_aarch64.dmg`,
    `Dianwo_${normalized}_aarch64.app.tar.gz`,
    `Dianwo_${normalized}_x64-setup.exe`,
    `Dianwo_${normalized}_chrome.zip`,
    `Dianwo_${normalized}_arm64.apk`,
    `Dianwo_${normalized}_arm64.aab`,
  ]
  return names.map((name) => {
    return {
      name,
      size: 0,
      url: getCdnAssetUrl(name),
    }
  })
}

const parsedLatestRelease = parseLatestRelease(latestReleaseJson)

export const latestRelease: LatestRelease = {
  ...parsedLatestRelease,
  assets:
    parsedLatestRelease.assets.length > 0
      ? parsedLatestRelease.assets
      : createFallbackAssets(parsedLatestRelease.version),
}

const getAssetMeta = (
  name: string
): Pick<LatestReleaseAssetRow, 'platform' | 'arch' | 'detail' | 'order'> => {
  const lowerName = name.toLowerCase()
  if (lowerName.endsWith('.dmg')) {
    return { platform: 'macOS', arch: 'Apple Silicon', order: 0 }
  }
  if (lowerName.endsWith('.app.tar.gz')) {
    return { platform: 'macOS', arch: 'Apple Silicon', detail: '自动更新包', order: 1 }
  }
  if (lowerName.endsWith('.exe') || lowerName.endsWith('.msi')) {
    return { platform: 'Windows', arch: 'x64', order: 2 }
  }
  if (lowerName.endsWith('.zip')) {
    return { platform: 'Chrome', arch: '扩展', detail: '解压后加载', order: 3 }
  }
  if (lowerName.endsWith('.apk')) {
    return { platform: 'Android', arch: 'arm64', order: 4 }
  }
  if (lowerName.endsWith('.aab')) {
    return { platform: 'Android', arch: 'arm64', detail: 'App Bundle', order: 5 }
  }
  if (lowerName.endsWith('.appimage')) {
    return { platform: 'Linux', arch: 'x64', order: 6 }
  }
  return { platform: '其他', arch: '', order: 99 }
}

export const getDownloadableAssets = (assets: LatestReleaseAsset[]): LatestReleaseAssetRow[] => {
  return assets
    .filter((asset) => {
      const lowerName = asset.name.toLowerCase()
      if (lowerName === 'latest.json') {
        return false
      }
      if (lowerName.endsWith('.sig') || lowerName.endsWith('.sha256')) {
        return false
      }
      return true
    })
    .map((asset) => {
      return {
        ...asset,
        ...getAssetMeta(asset.name),
      }
    })
    .sort((a, b) => {
      if (a.order !== b.order) {
        return a.order - b.order
      }
      return a.name.localeCompare(b.name)
    })
}
