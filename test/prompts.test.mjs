import assert from 'node:assert/strict'
import path from 'node:path'
import test from 'node:test'

import {
  AGENTS_FILES,
  createPromptService,
  detectNewline,
  failureOf,
  normalizeNewlines,
  utf8Length,
} from '../lib/prompts.js'

const WS = 'C:\\workspace'

function createMockFs() {
  const files = new Map()
  const writes = []
  let generation = 0
  return {
    files,
    writes,
    seed(absolutePath, content) {
      generation += 1
      files.set(absolutePath, { content, version: `v${generation}`, mtimeMs: 1700000000000 + generation })
      return `v${generation}`
    },
    fs: {
      async resolve(target) {
        return { targetKey: target, displayPath: target }
      },
      contains(parent, child) {
        return child.targetKey === parent.targetKey || child.targetKey.startsWith(parent.targetKey + path.sep)
      },
      async stat(target) {
        const record = files.get(target.targetKey)
        if (record === undefined) return undefined
        return { version: record.version, type: 'file', size: Buffer.byteLength(record.content, 'utf8') }
      },
      async readText(target) {
        const record = files.get(target.targetKey)
        if (record === undefined) {
          const error = new Error('not found')
          error.code = 'ENOENT'
          throw error
        }
        return record.content
      },
      async writeText(target, content, expected, signal, policy) {
        writes.push({ path: target.targetKey, content, expected, policy })
        const record = files.get(target.targetKey)
        if (expected !== undefined && expected.kind === 'createIfAbsent' && record !== undefined) {
          const error = new Error('exists')
          error.code = 'FS_STALE_VERSION'
          throw error
        }
        if (expected !== undefined && expected.kind === 'replaceIfVersion') {
          if (record === undefined) {
            const error = new Error('missing')
            error.code = 'FS_STALE_VERSION'
            throw error
          }
          if (record.version !== expected.version) {
            const error = new Error('stale')
            error.code = 'FS_STALE_VERSION'
            throw error
          }
        }
        generation += 1
        files.set(target.targetKey, { content, version: `v${generation}`, mtimeMs: 1700000000000 + generation })
        return { operation: record === undefined ? 'create' : 'update', version: `v${generation}` }
      },
    },
  }
}

function createFixture(options = {}) {
  const world = createMockFs()
  let status = options.status ?? 'ok'
  const workspace = {
    id: 'ws-1',
    title: 'demo',
    path: WS,
    status: async () => status,
  }
  const registry = {
    list: () => [workspace],
    get: id => (id === 'ws-1' ? workspace : undefined),
  }
  const service = createPromptService({
    fs: world.fs,
    registry,
    sandboxPolicy: options.sandboxPolicy,
    statMtime: async absolutePath => {
      const record = world.files.get(absolutePath)
      return record === undefined ? null : record.mtimeMs
    },
    join: path.join,
  })
  return {
    world,
    service,
    workspace,
    setStatus(next) { status = next },
  }
}

test('line-ending helpers keep the original style', () => {
  assert.equal(detectNewline('a\r\nb\r\n'), 'crlf')
  assert.equal(detectNewline('a\nb\n'), 'lf')
  assert.equal(detectNewline('a\r\nb\nc\n'), 'lf')
  assert.equal(detectNewline(''), 'lf')
  assert.equal(normalizeNewlines('a\nb\n', 'crlf'), 'a\r\nb\r\n')
  assert.equal(normalizeNewlines('a\r\nb\r\n', 'lf'), 'a\nb\n')
  assert.equal(utf8Length('提示词'), 9)
})

test('failure mapping keeps the stable code and explains FS_PERMISSION_DENIED', () => {
  const failure = failureOf({ code: 'FS_PERMISSION_DENIED', message: 'EPERM: operation not permitted' })
  assert.equal(failure.code, 'FS_PERMISSION_DENIED')
  assert.match(failure.message, /Permission denied/)
  assert.equal(failureOf(new Error('boom')).code, 'INTERNAL')
})

test('a create that reports FS_ALREADY_EXISTS becomes a conflict', async () => {
  const fixture = createFixture()
  fixture.world.fs.writeText = async () => {
    const error = new Error('exists')
    error.code = 'FS_ALREADY_EXISTS'
    throw error
  }
  await assert.rejects(
    fixture.service.save({ workspaceId: 'ws-1', file: 'AGENTS.md', content: 'x', baseExists: false }),
    error => error.code === 'FS_STALE_VERSION',
  )
})
test('list reports registry workspaces without scanning', async () => {
  const fixture = createFixture()
  fixture.world.seed(path.join(WS, 'AGENTS.md'), 'hello\n')
  const listed = await fixture.service.list()
  assert.equal(listed.warnBytes, 65536)
  assert.deepEqual(listed.files, AGENTS_FILES)
  assert.equal(listed.workspaces.length, 1)
  const workspace = listed.workspaces[0]
  assert.equal(workspace.path, WS)
  assert.equal(workspace.status, 'ok')
  assert.equal(workspace.files['AGENTS.md'].exists, true)
  assert.equal(workspace.files['AGENTS.md'].size, 6)
  assert.equal(workspace.files['AGENTS.md'].mtimeMs, 1700000000001)
  assert.equal(workspace.files['AGENTS.local.md'].exists, false)
})

test('list flags a missing directory', async () => {
  const fixture = createFixture()
  fixture.setStatus('missing-dir')
  const listed = await fixture.service.list()
  assert.equal(listed.workspaces[0].status, 'missing-dir')
  assert.equal(listed.workspaces[0].files['AGENTS.md'].dirMissing, true)
})

test('read returns an absent file as empty and unversioned', async () => {
  const fixture = createFixture()
  const value = await fixture.service.read({ workspaceId: 'ws-1', file: 'AGENTS.md' })
  assert.equal(value.exists, false)
  assert.equal(value.content, '')
  assert.equal(value.version, null)
})

test('create writes exact UTF-8 bytes and verifies the read-back', async () => {
  const fixture = createFixture()
  const content = '第一条\n第二条\n'
  const result = await fixture.service.save({
    workspaceId: 'ws-1',
    file: 'AGENTS.md',
    content,
    baseExists: false,
    baseVersion: null,
    baseNewline: null,
  })
  assert.equal(result.verified, true)
  assert.equal(result.bytes, Buffer.byteLength(content, 'utf8'))
  assert.equal(fixture.world.writes.length, 1)
  const write = fixture.world.writes[0]
  assert.equal(write.path, path.join(WS, 'AGENTS.md'))
  assert.equal(write.content, content)
  assert.deepEqual(write.expected, { kind: 'createIfAbsent' })
  assert.equal(write.policy.mode, 'workspace-write')
  assert.equal(write.policy.workspaceRoot, WS)
  assert.equal(fixture.world.files.get(path.join(WS, 'AGENTS.md')).content, content)
})

test('replace keeps the CRLF style of the original file', async () => {
  const fixture = createFixture()
  const file = path.join(WS, 'AGENTS.md')
  const version = fixture.world.seed(file, 'a\r\nb\r\n')
  const result = await fixture.service.save({
    workspaceId: 'ws-1',
    file: 'AGENTS.md',
    content: 'a\nb\nc\n',
    baseExists: true,
    baseVersion: version,
    baseNewline: 'crlf',
  })
  assert.equal(result.verified, true)
  assert.equal(result.newline, 'crlf')
  assert.equal(fixture.world.files.get(file).content, 'a\r\nb\r\nc\r\n')
})

test('replace with an LF file stays LF', async () => {
  const fixture = createFixture()
  const file = path.join(WS, 'AGENTS.local.md')
  const version = fixture.world.seed(file, 'a\n')
  const result = await fixture.service.save({
    workspaceId: 'ws-1',
    file: 'AGENTS.local.md',
    content: 'a\nb\n',
    baseExists: true,
    baseVersion: version,
    baseNewline: 'lf',
  })
  assert.equal(result.newline, 'lf')
  assert.equal(fixture.world.files.get(file).content, 'a\nb\n')
})

test('a stale version fails without writing', async () => {
  const fixture = createFixture()
  const file = path.join(WS, 'AGENTS.md')
  fixture.world.seed(file, 'old\n')
  await assert.rejects(
    fixture.service.save({
      workspaceId: 'ws-1',
      file: 'AGENTS.md',
      content: 'new\n',
      baseExists: true,
      baseVersion: 'v-stale',
      baseNewline: 'lf',
    }),
    error => error.code === 'FS_STALE_VERSION',
  )
  assert.equal(fixture.world.files.get(file).content, 'old\n')
  assert.equal(fixture.world.writes.length, 1)
})

test('a create that loses the race reports a conflict', async () => {
  const fixture = createFixture()
  const file = path.join(WS, 'AGENTS.md')
  fixture.world.seed(file, 'created elsewhere\n')
  await assert.rejects(
    fixture.service.save({
      workspaceId: 'ws-1',
      file: 'AGENTS.md',
      content: 'mine\n',
      baseExists: false,
      baseVersion: null,
      baseNewline: null,
    }),
    error => error.code === 'FS_STALE_VERSION',
  )
  assert.equal(fixture.world.files.get(file).content, 'created elsewhere\n')
})

test('sandbox denials keep their structured code', async () => {
  const fixture = createFixture()
  fixture.world.fs.writeText = async () => {
    const error = new Error('denied')
    error.code = 'FS_SANDBOX_DENIED'
    throw error
  }
  await assert.rejects(
    fixture.service.save({
      workspaceId: 'ws-1',
      file: 'AGENTS.md',
      content: 'x',
      baseExists: false,
    }),
    error => error.code === 'FS_SANDBOX_DENIED',
  )
})

test('a missing workspace directory is reported before any write', async () => {
  const fixture = createFixture({ status: 'missing-dir' })
  await assert.rejects(
    fixture.service.save({ workspaceId: 'ws-1', file: 'AGENTS.md', content: 'x', baseExists: false }),
    error => error.code === 'WORKSPACE_MISSING',
  )
  assert.equal(fixture.world.writes.length, 0)
})

test('an unknown workspace and a foreign file name are rejected', async () => {
  const fixture = createFixture()
  await assert.rejects(
    fixture.service.save({ workspaceId: 'nope', file: 'AGENTS.md', content: 'x', baseExists: false }),
    error => error.code === 'WORKSPACE_UNKNOWN',
  )
  await assert.rejects(
    fixture.service.save({ workspaceId: 'ws-1', file: 'README.md', content: 'x', baseExists: false }),
    error => error.code === 'BAD_FILE',
  )
})

test('a read-only deployment refuses to save', async () => {
  const fixture = createFixture({ sandboxPolicy: { resolve: () => ({ mode: 'read-only', workspaceRoot: WS }) } })
  await assert.rejects(
    fixture.service.save({ workspaceId: 'ws-1', file: 'AGENTS.md', content: 'x', baseExists: false }),
    error => error.code === 'SANDBOX_READ_ONLY',
  )
})

test('a target outside the workspace is rejected', async () => {
  const fixture = createFixture()
  fixture.world.fs.contains = () => false
  await assert.rejects(
    fixture.service.save({ workspaceId: 'ws-1', file: 'AGENTS.md', content: 'x', baseExists: false }),
    error => error.code === 'OUTSIDE_WORKSPACE',
  )
})

test('large content warns but still saves', async () => {
  const fixture = createFixture()
  const content = `${'x'.repeat(66000)}\n`
  const result = await fixture.service.save({
    workspaceId: 'ws-1',
    file: 'AGENTS.md',
    content,
    baseExists: false,
    baseVersion: null,
    baseNewline: null,
  })
  assert.equal(result.tooLarge, true)
  assert.equal(result.verified, true)
  assert.equal(fixture.world.files.get(path.join(WS, 'AGENTS.md')).content.length, content.length)
})
