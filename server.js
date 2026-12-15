/**
 * Host half: a private JSON-RPC route over the DSH filesystem and workspace
 * registry. The Client page is the only caller; every request must pass
 * Connection's browser/API admission. It edits one workspace AGENTS.md per
 * workspace and the user-global AGENTS.md under the DSH home.
 */
import { promises as fsp } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import {
  createPromptService,
  failureOf,
  PromptError,
  resolveDshHome,
} from './lib/prompts.js'

const CHANNEL = '/workspace-prompts'
const MAX_BODY_BYTES = 8 * 1024 * 1024

/**
 * All of these must be mounted before the route is registered. `webServer`
 * owns the route; `connection` owns admission for browser requests.
 */
export const inject = ['connection', 'webServer', 'workspaceRegistry', 'fs']

class RpcHttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export function apply(ctx) {
  const dshHome = path.resolve(resolveDshHome(process.env.DSH_HOME, os.homedir()))
  const service = createPromptService({
    fs: ctx.fs,
    registry: ctx.workspaceRegistry,
    sandboxPolicy: ctx.get('sandboxPolicy'),
    statMtime: readModificationTime,
    join: path.join,
    globalRoot: dshHome,
    globalFile: path.join(dshHome, 'AGENTS.md'),
  })

  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: CHANNEL,
    handler: async (req, res) => {
      const admission = ctx.connection.admit(req)
      if ('rejection' in admission) {
        res.writeHead(admission.rejection)
        res.end(admission.rejection === 401 ? 'unauthorized' : 'forbidden')
        return
      }
      await serveRpc(req, res, admission.peer, async (endpoint, payload, signal) => {
        try {
          const body = payload !== null && typeof payload === 'object' && !Array.isArray(payload) ? payload : {}
          let value
          if (endpoint === 'list') value = await service.list()
          else if (endpoint === 'read') value = await service.read(body, signal)
          else if (endpoint === 'save') value = await service.save(body, signal)
          else if (endpoint === 'global-read') value = await service.readGlobal(signal)
          else if (endpoint === 'global-save') value = await service.saveGlobal(body, signal)
          else throw new PromptError('UNKNOWN_ENDPOINT', `Unknown endpoint: ${endpoint}`, { endpoint })
          return { ok: true, value }
        } catch (error) {
          return { ok: false, error: failureOf(error) }
        }
      })
    },
  }), 'workspace-prompts: RPC route')
}

/**
 * Serve one Connection-style unary RPC request on our own prefix route.
 *
 * `connection.rpc.handle` cannot be used here: this DSH build registers its
 * route through the Connection service's own context, which does not inject
 * `webServer`. Registering the route ourselves and calling
 * `connection.admit(req)` keeps the same wire format, browser authentication,
 * and owner-only admission.
 */
async function serveRpc(req, res, peer, handler) {
  const url = new URL(req.url ?? '/', 'http://dsh.internal')
  const endpoint = url.pathname.startsWith(`${CHANNEL}/`)
    ? url.pathname.slice(CHANNEL.length + 1)
    : undefined
  if (req.method !== 'POST' || endpoint === undefined || !validEndpoint(endpoint)) {
    res.writeHead(404)
    res.end('not found')
    return
  }

  const mediaType = String(req.headers['content-type'] ?? '').split(';', 1)[0].trim().toLowerCase()
  if (mediaType !== 'application/json') {
    res.writeHead(415)
    res.end('content type must be application/json')
    return
  }

  let envelope
  try {
    envelope = await readJsonBody(req)
  } catch (error) {
    if (error instanceof RpcHttpError) {
      res.writeHead(error.status)
      res.end(error.message)
      return
    }
    res.writeHead(400)
    res.end('body is not JSON')
    return
  }

  if (envelope === null || typeof envelope !== 'object' || envelope.type !== 'client-request'
    || typeof envelope.rpcId !== 'string' || envelope.rpcId === ''
    || typeof envelope.method !== 'string') {
    writeError(res, 'invalid-request', {
      code: 'gateway/bad-request',
      message: 'invalid client-request message',
      details: {},
    })
    return
  }
  if (envelope.method !== endpoint) {
    writeError(res, envelope.rpcId, {
      code: 'gateway/bad-request',
      message: `method ${JSON.stringify(envelope.method)} does not match endpoint ${JSON.stringify(endpoint)}`,
      details: {},
    })
    return
  }

  const controller = new AbortController()
  req.on('close', () => controller.abort())
  let result
  try {
    result = await handler(endpoint, envelope.payload, controller.signal)
  } catch (error) {
    writeError(res, envelope.rpcId, {
      code: 'gateway/internal',
      message: typeof error?.message === 'string' ? error.message : String(error),
      details: {},
    })
    return
  }

  const body = { type: 'server-response', rpcId: envelope.rpcId, result }
  res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(body))
}

function writeError(res, rpcId, error) {
  const body = { type: 'server-response', rpcId, result: { ok: false, error } }
  res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(body))
}

function validEndpoint(endpoint) {
  const segments = endpoint.split('/')
  return segments.length > 0 && segments.every(segment => /^[A-Za-z0-9_$.-]+$/.test(segment))
}

async function readJsonBody(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_BODY_BYTES) throw new RpcHttpError(413, 'request body is too large')
    chunks.push(chunk)
  }
  const text = Buffer.concat(chunks).toString('utf8')
  if (text === '') return undefined
  return JSON.parse(text)
}

/**
 * Metadata-only modification time. DSH's `fs` contract exposes version and size
 * but no mtime, so the page reads it from the host filesystem for display. The
 * read never touches content and never writes; content still goes through
 * `ctx.fs`, and the sandbox only fences mutations.
 */
async function readModificationTime(absolutePath) {
  try {
    const stat = await fsp.stat(absolutePath)
    return stat.mtimeMs
  } catch {
    return null
  }
}
