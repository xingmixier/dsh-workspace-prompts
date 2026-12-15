import test from 'node:test'
import assert from 'node:assert/strict'

import {
  AGENTS_FILE,
  LEGACY_LOCAL_FILE,
  createPromptService,
  detectNewline,
  normalizeNewlines,
  resolveDshHome,
} from '../lib/prompts.js'

function createEnv(initial = {}, options = {}) {
  const files = new Map()
  const dirs = new Set(options.dirs ?? ['/ws/a', '/home/.dsh'])
  let seq = 0
  let lastPolicy
  const key = p => p.replace(/\\/g, '/')
  for (const [p, content] of Object.entries(initial)) {
    files.set(key(p), { content, version: `v${++seq}`, mtimeMs: 1000 + seq })
  }
  const fs = {
    async resolve(p) {
      return { targetKey: key(p), displayPath: p }
    },
    async stat(target) {
      if (files.has(target.targetKey)) {
        const file = files.get(target.targetKey)
        return {
          type: 'file',
          version: file.version,
          size: new TextEncoder().encode(file.content).length,
        }
      }
      if (dirs.has(target.targetKey)) return { type: 'directory' }
      return undefined
    },
    async readText(target) {
      const file = files.get(target.targetKey)
      if (!file) {
        const error = new Error('missing')
        error.code = 'ENOENT'
        throw error
      }
      return file.content
    },
    async writeText(target, content, expected, _signal, policy) {
      lastPolicy = policy
      if (options.blockWrites) {
        const error = new Error('denied')
        error.code = 'FS_SANDBOX_DENIED'
        throw error
      }
      const existing = files.get(target.targetKey)
      if (expected?.kind === 'createIfAbsent' && existing) {
        const error = new Error('exists')
        error.code = 'FS_ALREADY_EXISTS'
        throw error
      }
      if (expected?.kind === 'replaceIfVersion' && (!existing || existing.version !== expected.version)) {
        const error = new Error('stale')
        error.code = 'FS_STALE_VERSION'
        throw error
      }
      files.set(target.targetKey, { content, version: `v${++seq}`, mtimeMs: 2000 + seq })
    },
    contains(parent, child) {
      return child.targetKey === parent.targetKey || child.targetKey.startsWith(`${parent.targetKey}/`)
    },
  }
  const workspace = {
    id: 'w1',
    title: 'Workspace A',
    path: '/ws/a',
    status: async () => options.workspaceStatus ?? 'ok',
  }
  const registry = {
    list: () => [workspace],
    get: id => (id === 'w1' ? workspace : undefined),
  }
  const service = createPromptService({
    fs,
    registry,
    sandboxPolicy: options.sandboxPolicy ?? {
      resolve: () => ({ mode: 'workspace-write' }),
      additionalWritableRoots: [],
    },
    statMtime: async p => files.get(key(p))?.mtimeMs ?? null,
    join: (a, b) => `${a}/${b}`,
    globalRoot: '/home/.dsh',
    globalFile: '/home/.dsh/AGENTS.md',
  })
  return {
    service,
    files,
    key,
    lastPolicy: () => lastPolicy,
    mutate(p, content) {
      const entry = files.get(key(p))
      files.set(key(p), { content, version: `v${++seq}`, mtimeMs: 9000 + seq })
      return entry
    },
  }
}

test('list exposes only AGENTS.md per workspace plus the global prompt', async () => {
  const env = createEnv({
    '/ws/a/AGENTS.md': '# ws\r\n',
    '/ws/a/AGENTS.local.md': '# legacy\r\n',
    '/home/.dsh/AGENTS.md': '# global\r\n',
  })
  const value = await env.service.list()
  assert.deepEqual(value.files, [AGENTS_FILE])
  const ws = value.workspaces[0]
  assert.equal(ws.files[AGENTS_FILE].exists, true)
  assert.equal(ws.files[LEGACY_LOCAL_FILE], undefined)
  assert.equal(ws.legacyLocalExists, true)
  assert.equal(value.global.path, '/home/.dsh/AGENTS.md')
  assert.equal(value.global.exists, true)
  assert.equal(value.global.size, 10)
})

test('list reports a missing global prompt and hidden legacy flag when absent', async () => {
  const env = createEnv({ '/ws/a/AGENTS.md': 'x' })
  const value = await env.service.list()
  assert.equal(value.global.exists, false)
  assert.equal(value.workspaces[0].legacyLocalExists, false)
})

test('AGENTS.local.md can neither be read nor saved', async () => {
  const env = createEnv({ '/ws/a/AGENTS.local.md': 'legacy' })
  await assert.rejects(
    env.service.read({ workspaceId: 'w1', file: LEGACY_LOCAL_FILE }),
    error => error.code === 'BAD_FILE',
  )
  await assert.rejects(
    env.service.save({ workspaceId: 'w1', file: LEGACY_LOCAL_FILE, content: 'x', baseExists: false }),
    error => error.code === 'BAD_FILE',
  )
})

test('workspace save preserves CRLF and verifies bytes; legacy file stays untouched', async () => {
  const env = createEnv({
    '/ws/a/AGENTS.md': 'a\r\nb\r\n',
    '/ws/a/AGENTS.local.md': 'legacy\r\n',
  })
  const read = await env.service.read({ workspaceId: 'w1', file: AGENTS_FILE })
  assert.equal(read.newline, 'crlf')
  const saved = await env.service.save({
    workspaceId: 'w1',
    file: AGENTS_FILE,
    content: 'x\ny',
    baseExists: true,
    baseVersion: read.version,
    baseNewline: 'crlf',
  })
  assert.equal(saved.verified, true)
  assert.equal(env.files.get('/ws/a/AGENTS.md').content, 'x\r\ny')
  assert.equal(env.files.get('/ws/a/AGENTS.local.md').content, 'legacy\r\n')
  assert.equal(saved.newline, 'crlf')
})

test('stale workspace version is rejected', async () => {
  const env = createEnv({ '/ws/a/AGENTS.md': 'orig' })
  const read = await env.service.read({ workspaceId: 'w1', file: AGENTS_FILE })
  env.mutate('/ws/a/AGENTS.md', 'changed elsewhere')
  await assert.rejects(
    env.service.save({
      workspaceId: 'w1',
      file: AGENTS_FILE,
      content: 'mine',
      baseExists: true,
      baseVersion: read.version,
      baseNewline: 'lf',
    }),
    error => error.code === 'FS_STALE_VERSION',
  )
})

test('global read without a file returns an empty draft; create then update works', async () => {
  const env = createEnv({ '/ws/a/AGENTS.md': 'ws' })
  const missing = await env.service.readGlobal()
  assert.equal(missing.exists, false)
  assert.equal(missing.content, '')
  const created = await env.service.saveGlobal({ content: 'global\n', baseExists: false })
  assert.equal(created.verified, true)
  assert.equal(env.files.get('/home/.dsh/AGENTS.md').content, 'global\n')
  const policy = env.lastPolicy()
  assert.equal(policy.mode, 'workspace-write')
  assert.equal(policy.workspaceRoot, '/home/.dsh')

  const again = await env.service.readGlobal()
  assert.equal(again.exists, true)
  const updated = await env.service.saveGlobal({
    content: 'global2',
    baseExists: true,
    baseVersion: again.version,
    baseNewline: 'lf',
  })
  assert.equal(updated.verified, true)
  assert.equal(env.files.get('/home/.dsh/AGENTS.md').content, 'global2')
})

test('global save rejects stale versions and read-only deployments', async () => {
  const env = createEnv({ '/home/.dsh/AGENTS.md': 'g' })
  const read = await env.service.readGlobal()
  env.mutate('/home/.dsh/AGENTS.md', 'other')
  await assert.rejects(
    env.service.saveGlobal({ content: 'x', baseExists: true, baseVersion: read.version, baseNewline: 'lf' }),
    error => error.code === 'FS_STALE_VERSION',
  )

  const readOnly = createEnv({ '/home/.dsh/AGENTS.md': 'g' }, {
    sandboxPolicy: { resolve: () => ({ mode: 'read-only' }) },
  })
  const state = await readOnly.service.readGlobal()
  await assert.rejects(
    readOnly.service.saveGlobal({ content: 'x', baseExists: true, baseVersion: state.version, baseNewline: 'lf' }),
    error => error.code === 'SANDBOX_READ_ONLY',
  )
})

test('global write is contained to the DSH home', async () => {
  const env = createEnv({})
  const service = createPromptService({
    fs: {
      ...env.service,
      resolve: async p => ({ targetKey: p, displayPath: p }),
      stat: async () => undefined,
      readText: async () => '',
      writeText: async () => {},
      contains: () => false,
    },
    registry: { list: () => [], get: () => undefined },
    sandboxPolicy: { resolve: () => ({ mode: 'workspace-write' }) },
    statMtime: async () => null,
    join: (a, b) => `${a}/${b}`,
    globalRoot: '/home/.dsh',
    globalFile: '/home/.dsh/AGENTS.md',
  })
  await assert.rejects(
    service.saveGlobal({ content: 'x', baseExists: false }),
    error => error.code === 'OUTSIDE_WORKSPACE',
  )
})

test('newline helpers', () => {
  assert.equal(detectNewline('a\r\nb\r\n'), 'crlf')
  assert.equal(detectNewline('a\nb\n'), 'lf')
  assert.equal(normalizeNewlines('a\nb\n', 'crlf'), 'a\r\nb\r\n')
  assert.equal(normalizeNewlines('a\r\nb\r\n', 'lf'), 'a\nb\n')
})

test('resolveDshHome follows DSH_HOME with tilde expansion', () => {
  assert.equal(resolveDshHome(undefined, '/home/u'), '/home/u/.dsh')
  assert.equal(resolveDshHome('  ', '/home/u'), '/home/u/.dsh')
  assert.equal(resolveDshHome('/custom/home', '/home/u'), '/custom/home')
  assert.equal(resolveDshHome('~', '/home/u'), '/home/u')
  assert.equal(resolveDshHome('~/.dsh', '/home/u'), '/home/u/.dsh')
  assert.equal(resolveDshHome('~/custom', '/home/u'), '/home/u/custom')
  assert.equal(resolveDshHome(undefined, undefined), '.dsh')
})
