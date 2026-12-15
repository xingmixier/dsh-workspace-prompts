/**
 * Host half: a private unary RPC channel through Connection. The Client page
 * is the only caller; Connection registers and authenticates the channel.
 * It edits one workspace AGENTS.md per workspace and the user-global AGENTS.md
 * under the DSH home.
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

/**
 * `webServer` is required by Connection's channel registration; `connection`,
 * `workspaceRegistry` and `fs` are needed by this plugin.
 */
export const inject = ['connection', 'webServer', 'workspaceRegistry', 'fs']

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

  ctx.effect(() => ctx.connection.rpc.handle(CHANNEL, async (endpoint, payload, signal) => {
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
  }), 'workspace-prompts: RPC channel')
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
