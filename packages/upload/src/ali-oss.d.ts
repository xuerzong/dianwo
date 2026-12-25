declare module 'ali-oss' {
  export interface OssOptions {
    accessKeyId: string
    accessKeySecret: string
    bucket: string
    region: string
    secure?: boolean
    endpoint?: string
    timeout?: number
  }

  export interface OssPutOptions {
    mime?: string
    headers?: Record<string, string>
  }

  export interface OssPutResult {
    name?: string
    url?: string
    res?: {
      status?: number
      headers?: Record<string, string>
    }
  }

  export default class OSS {
    constructor(options: OssOptions)
    put(
      name: string,
      file: Buffer | Uint8Array | string,
      options?: OssPutOptions
    ): Promise<OssPutResult>
  }
}
