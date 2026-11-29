/**
 * Standalone Node.js API Gateway Server
 * Can run standalone via `node server.js` or `tsx server.ts`
 */

import http from 'node:http'
import { handleGatewayRoute } from './router'
import { GATEWAY_CONFIG } from './config'

const server = http.createServer(async (req, res) => {
  const host = req.headers.host || 'localhost:3000'
  const protocol = 'http'
  const fullUrl = `${protocol}://${host}${req.url}`
  const parsedUrl = new URL(fullUrl)

  // Standard CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Request-Id, x-admin-key')

  if (req.method === 'OPTIONS') {
    res.writeHead(204)
    res.end()
    return
  }

  try {
    const webReq = new Request(fullUrl, {
      method: req.method,
      headers: req.headers as any,
    })

    const clientIp = req.socket.remoteAddress || '127.0.0.1'
    const response = await handleGatewayRoute(webReq, parsedUrl.pathname, clientIp)

    res.writeHead(response.status, Object.fromEntries(response.headers.entries()))
    const body = await response.arrayBuffer()
    res.end(Buffer.from(body))
  } catch (err: any) {
    res.writeHead(500, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ error: 'INTERNAL_GATEWAY_ERROR', message: err.message }))
  }
})

const PORT = GATEWAY_CONFIG.port || 3000
server.listen(PORT, () => {
  console.log(`[Uday API Gateway] Running on http://${GATEWAY_CONFIG.host}:${PORT}`)
  console.log(`[Uday API Gateway] Health check available at: http://${GATEWAY_CONFIG.host}:${PORT}/api/health`)
})
