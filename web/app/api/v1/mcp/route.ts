import { createMcpPostHandler, handleMcpMethodNotAllowed } from '@/lib/server/mcp/http'

export { handleMcpMethodNotAllowed as GET, handleMcpMethodNotAllowed as DELETE }

export const POST = createMcpPostHandler()
