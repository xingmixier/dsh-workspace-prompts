/**
 * Prompt-file operations, independent of the Cordis runtime.
 *
 * The Host half passes the real `ctx.fs`, `ctx.workspaceRegistry`,
 * `ctx.sandboxPolicy`, `path.join`, a metadata-only mtime reader, and the
 * DSH-home global prompt paths; tests pass the same shape. Content reads and
 * writes go through `ctx.fs` only.
 */

/** Workspace prompt file this plugin edits. */
export const AGENTS_FILE = 'AGENTS.md'

/** Workspace prompt files this plugin edits (only AGENTS.md since v2). */
export const AGENTS_FILES = [AGENTS_FILE]

/** Legacy per-workspace overlay: never edited, only reported as still present. */
export const LEGACY_LOCAL_FILE = 'AGENTS.local.md'

/** Warn (never block) above this UTF-8 byte size. */
export const WARN_BYTES = 65536

/** A failure with a stable code the Client can localize. */
export class PromptError extends Error {
  constructor(code, message, details) {
    super(message)
    this.name = 'PromptError'
    this.code = code
    this.details = details && typeof details === 'object' ? details : {}
  }
}

const FS_MESSAGES = {
  FS_SANDBOX_DENIED: 'The sandbox policy denied this file operation.',
  FS_STALE_VERSION: 'The file changed since it was read.',
  FS_NOT_FOUND: 'The file does not exist.',
  FS_NOT_DIRECTORY: 'A path component is not a directory.',
  FS_NOT_TEXT: 'The file is not valid UTF-8 text.',
  FS_NOT_REGULAR_FILE: 'The target is not a regular file.',
  FS_TOO_LARGE: 'The file is too large for this operation.',
  FS_PERMISSION_DENIED: 'Permission denied: the file cannot be written. It may be read-only.',
  FS_IO_ERROR: 'The file could not be read or written.',
  FS_ALREADY_EXISTS: 'The file already exists.',
  FS_ABORTED: 'The operation was cancelled.',
  FS_SAME_TARGET: 'Source and destination are the same file.',
  ENOENT: 'The path does not exist.',
  ENOTDIR: 'A path component is not a directory.',
  EACCES: 'Permission denied.',
  EPERM: 'The operation is not permitted.',
  EISDIR: 'The target is a directory.',
  ENOSPC: 'No space is left on the device.',
  EBUSY: 'The file is busy.',
}

/** Normalize any thrown value into `{ code, message, details }`. */
export function failureOf(error) {
  if (error instanceof PromptError) {
    return { code: error.code, message: error.message, details: error.details }
  }
  const rawCode = typeof error?.code === 'string' && error.code !== '' ? error.code : ''
  const rawMessage = typeof error?.message === 'string' ? error.message : String(error ?? '')
  const code = rawCode || 'INTERNAL'
  const message = FS_MESSAGES[code] ?? (rawMessage || 'The file operation failed.')
  return {
    code,
    message,
    details: { raw: rawMessage.length > 500 ? `${rawMessage.slice(0, 500)}…` : rawMessage },
  }
}

/** Detect the line-ending style an existing file uses. */
export function detectNewline(text) {
  const crlf = (text.match(/\r\n/g) ?? []).length
  const lf = (text.match(/(?<!\r)\n/g) ?? []).length
  return crlf > 0 && crlf >= lf ? 'crlf' : 'lf'
}

/** Convert an editor buffer (LF) to the file's original style. */
export function normalizeNewlines(text, newline) {
  const lf = text.replace(/\r\n/g, '\n')
  return newline === 'crlf' ? lf.replace(/\n/g, '\r\n') : lf
}

/** UTF-8 byte length, matching what is written to disk. */
export function utf8Length(text) {
  return new TextEncoder().encode(text).length
}

/** Byte-exact comparison of two strings after UTF-8 encoding. */
export function sameUtf8(left, right) {
  const a = new TextEncoder().encode(left)
  const b = new TextEncoder().encode(right)
  if (a.length !== b.length) return false
  for (let index = 0; index < a.length; index += 1) {
    if (a[index] !== b[index]) return false
  }
  return true
}

/**
 * Resolve the harness home the same way DSH does: a non-empty `$DSH_HOME`
 * wins, otherwise `<home>/.dsh`; a leading `~` expands to the home directory.
 */
export function resolveDshHome(envHome, homedir) {
  const raw = typeof envHome === 'string' ? envHome.trim() : ''
  const trimmedHome = homedir === undefined || homedir === null || homedir === ''
    ? ''
    : homedir.replace(/[\\/]+$/, '')
  if (raw === '') return trimmedHome === '' ? '.dsh' : `${trimmedHome}/.dsh`
  if (trimmedHome === '') return raw
  if (raw === '~') return trimmedHome
  if (raw.startsWith('~/') || raw.startsWith('~\\')) return `${trimmedHome}/${raw.slice(2)}`
  return raw
}

function versionOf(info) {
  return info !== undefined && info.version !== undefined && info.version !== null
    ? String(info.version)
    : null
}

function sizeOf(info, fallback) {
  return info !== undefined && typeof info.size === 'number' ? info.size : fallback
}

function asPromptError(error) {
  const failure = failureOf(error)
  return new PromptError(failure.code, failure.message, failure.details)
}

/**
 * Create the prompt service.
 * @param {object} options
 * @param {object} options.fs - DSH filesystem service (`resolve`, `stat`, `readText`, `writeText`, `contains`).
 * @param {object} options.registry - DSH workspace registry (`list`, `get`).
 * @param {object|undefined} options.sandboxPolicy - DSH sandbox policy service, when mounted.
 * @param {(path: string) => Promise<number|null>} options.statMtime - metadata-only modification time.
 * @param {(...parts: string[]) => string} options.join - platform path join.
 * @param {string} options.globalRoot - DSH home directory holding the user-global prompt.
 * @param {string} options.globalFile - absolute path of the user-global AGENTS.md.
 */
export function createPromptService({ fs, registry, sandboxPolicy, statMtime, join, globalRoot, globalFile }) {
  if (!fs || typeof fs.resolve !== 'function' || typeof fs.writeText !== 'function') {
    throw new Error('workspace-prompts: the filesystem service is required')
  }
  if (!registry || typeof registry.list !== 'function') {
    throw new Error('workspace-prompts: the workspace registry is required')
  }
  if (typeof join !== 'function') throw new Error('workspace-prompts: path.join is required')

  const joinPath = join
  const readMtime = typeof statMtime === 'function' ? statMtime : async () => null
  const hasGlobal = typeof globalRoot === 'string' && globalRoot !== ''
    && typeof globalFile === 'string' && globalFile !== ''

  function requireGlobal() {
    if (!hasGlobal) {
      throw new PromptError('GLOBAL_UNAVAILABLE', 'The global prompt location is not configured.', {})
    }
  }

  function workspaceById(id) {
    if (typeof id !== 'string' || id === '') {
      throw new PromptError('BAD_REQUEST', 'workspaceId is required.', {})
    }
    const fromRegistry = typeof registry.get === 'function' ? registry.get(id) : undefined
    const workspace = fromRegistry ?? registry.list().find(candidate => String(candidate.id) === id)
    if (workspace === undefined) {
      throw new PromptError('WORKSPACE_UNKNOWN', `Unknown workspace: ${id}`, { workspaceId: id })
    }
    return workspace
  }

  function fileNameOf(name) {
    if (name !== AGENTS_FILE) {
      throw new PromptError('BAD_FILE', 'Only AGENTS.md is editable.', { file: name })
    }
    return AGENTS_FILE
  }

  async function statusOf(workspace) {
    try {
      const status = await workspace.status()
      return status === 'ok' ? 'ok' : 'missing-dir'
    } catch {
      return 'missing-dir'
    }
  }

  async function ensureDirectory(workspace) {
    const status = await statusOf(workspace)
    if (status !== 'ok') {
      throw new PromptError('WORKSPACE_MISSING', `The workspace directory is missing: ${workspace.path}`, {
        path: workspace.path,
      })
    }
  }

  async function inspectFile(workspace, file) {
    const absolutePath = joinPath(workspace.path, file)
    const entry = {
      exists: false,
      size: null,
      mtimeMs: null,
      version: null,
      invalid: false,
      dirMissing: false,
    }
    let target
    try {
      target = await fs.resolve(absolutePath)
    } catch (error) {
      entry.dirMissing = true
      entry.errorCode = failureOf(error).code
      return entry
    }
    let info
    try {
      info = await fs.stat(target)
    } catch (error) {
      entry.errorCode = failureOf(error).code
      return entry
    }
    if (info === undefined) return entry
    if (info.type !== 'file') {
      entry.invalid = true
      return entry
    }
    entry.exists = true
    entry.size = sizeOf(info, null)
    entry.version = versionOf(info)
    entry.mtimeMs = await readMtime(absolutePath)
    return entry
  }

  async function legacyLocalExists(workspace) {
    try {
      const target = await fs.resolve(joinPath(workspace.path, LEGACY_LOCAL_FILE))
      const info = await fs.stat(target)
      return info !== undefined && info.type === 'file'
    } catch {
      return false
    }
  }

  async function inspectGlobal() {
    const entry = {
      path: hasGlobal ? globalFile : null,
      exists: false,
      size: null,
      mtimeMs: null,
      version: null,
      invalid: false,
      dirMissing: false,
    }
    if (!hasGlobal) {
      entry.errorCode = 'GLOBAL_UNAVAILABLE'
      return entry
    }
    try {
      const rootTarget = await fs.resolve(globalRoot)
      const rootInfo = await fs.stat(rootTarget)
      if (rootInfo === undefined || rootInfo.type !== 'directory') {
        entry.dirMissing = true
        return entry
      }
    } catch (error) {
      entry.dirMissing = true
      entry.errorCode = failureOf(error).code
      return entry
    }
    let target
    try {
      target = await fs.resolve(globalFile)
    } catch (error) {
      entry.errorCode = failureOf(error).code
      return entry
    }
    let info
    try {
      info = await fs.stat(target)
    } catch (error) {
      entry.errorCode = failureOf(error).code
      return entry
    }
    if (info === undefined) return entry
    if (info.type !== 'file') {
      entry.invalid = true
      return entry
    }
    entry.exists = true
    entry.size = sizeOf(info, null)
    entry.version = versionOf(info)
    entry.mtimeMs = await readMtime(globalFile)
    return entry
  }

  /** Every registered workspace plus the global prompt's state. */
  async function list() {
    const workspaces = []
    for (const workspace of registry.list()) {
      const status = await statusOf(workspace)
      const files = {}
      let legacyLocal = false
      if (status !== 'ok') {
        files[AGENTS_FILE] = {
          exists: false,
          size: null,
          mtimeMs: null,
          version: null,
          invalid: false,
          dirMissing: true,
        }
      } else {
        files[AGENTS_FILE] = await inspectFile(workspace, AGENTS_FILE)
        legacyLocal = await legacyLocalExists(workspace)
      }
      workspaces.push({
        id: String(workspace.id),
        title: typeof workspace.title === 'string' ? workspace.title : '',
        path: workspace.path,
        status,
        files,
        legacyLocalExists: legacyLocal,
      })
    }
    return { warnBytes: WARN_BYTES, files: AGENTS_FILES, global: await inspectGlobal(), workspaces }
  }

  async function readAt({ rootPath, absolutePath, missingCode, missingMessage, signal }) {
    try {
      await fs.resolve(rootPath)
    } catch {
      throw new PromptError(missingCode, missingMessage, { path: rootPath })
    }
    let target
    try {
      target = await fs.resolve(absolutePath)
    } catch {
      throw new PromptError(missingCode, missingMessage, { path: rootPath })
    }

    let info
    try {
      info = await fs.stat(target, signal)
    } catch (error) {
      throw asPromptError(error)
    }
    if (info === undefined) {
      return {
        exists: false,
        content: '',
        size: 0,
        mtimeMs: null,
        version: null,
        newline: 'lf',
        absolutePath,
      }
    }
    if (info.type !== 'file') {
      throw new PromptError('FS_NOT_REGULAR_FILE', 'The target is not a regular file.', { path: absolutePath })
    }

    let content
    try {
      content = await fs.readText(target, signal)
    } catch (error) {
      throw asPromptError(error)
    }

    return {
      exists: true,
      content,
      size: sizeOf(info, utf8Length(content)),
      mtimeMs: await readMtime(absolutePath),
      version: versionOf(info),
      newline: detectNewline(content),
      absolutePath,
    }
  }

  /** Read one workspace prompt file as text with its version, size, and line-ending style. */
  async function read(payload, signal) {
    const workspace = workspaceById(payload?.workspaceId)
    fileNameOf(payload?.file)
    await ensureDirectory(workspace)
    return readAt({
      rootPath: workspace.path,
      absolutePath: joinPath(workspace.path, AGENTS_FILE),
      missingCode: 'WORKSPACE_MISSING',
      missingMessage: `The workspace directory is missing: ${workspace.path}`,
      signal,
    })
  }

  /** Read the user-global prompt file as text with its version, size, and line-ending style. */
  async function readGlobal(signal) {
    requireGlobal()
    return readAt({
      rootPath: globalRoot,
      absolutePath: globalFile,
      missingCode: 'GLOBAL_MISSING',
      missingMessage: `The DSH home directory is missing: ${globalRoot}`,
      signal,
    })
  }

  function sandboxMode() {
    if (!sandboxPolicy || typeof sandboxPolicy.resolve !== 'function') return 'workspace-write'
    let resolved
    try {
      resolved = sandboxPolicy.resolve()
    } catch {
      return 'workspace-write'
    }
    if (resolved !== undefined && resolved !== null && resolved.mode === 'read-only') {
      throw new PromptError('SANDBOX_READ_ONLY', 'The deployment sandbox mode is read-only; saving is blocked.', {})
    }
    return 'workspace-write'
  }

  function policyFor(root) {
    const policy = { mode: 'workspace-write', workspaceRoot: root }
    if (sandboxPolicy !== undefined && sandboxPolicy !== null
      && Array.isArray(sandboxPolicy.additionalWritableRoots)
      && sandboxPolicy.additionalWritableRoots.length > 0) {
      policy.additionalWritableRoots = sandboxPolicy.additionalWritableRoots
    }
    policy.mode = sandboxMode()
    return policy
  }

  async function saveAt({
    rootPath,
    absolutePath,
    missingCode,
    missingMessage,
    payload,
    signal,
  }) {
    const content = payload?.content
    if (typeof content !== 'string') {
      throw new PromptError('BAD_REQUEST', 'content must be a string.', {})
    }

    const baseExists = payload?.baseExists === true
    const baseVersion = typeof payload?.baseVersion === 'string' && payload.baseVersion !== ''
      ? payload.baseVersion
      : null
    if (baseExists && baseVersion === null) {
      throw new PromptError('BAD_REQUEST', 'baseVersion is required when the file already exists.', {})
    }
    let baseNewline = 'lf'
    if (baseExists) {
      if (payload?.baseNewline !== 'crlf' && payload?.baseNewline !== 'lf') {
        throw new PromptError('BAD_REQUEST', 'baseNewline must be "crlf" or "lf" when the file already exists.', {})
      }
      baseNewline = payload.baseNewline
    }

    let directoryTarget
    try {
      directoryTarget = await fs.resolve(rootPath)
    } catch {
      throw new PromptError(missingCode, missingMessage, { path: rootPath })
    }
    let target
    try {
      target = await fs.resolve(absolutePath)
    } catch {
      throw new PromptError(missingCode, missingMessage, { path: rootPath })
    }
    if (directoryTarget !== undefined && target !== undefined && typeof fs.contains === 'function') {
      let inside = true
      try {
        inside = fs.contains(directoryTarget, target)
      } catch {
        inside = true
      }
      if (!inside) {
        throw new PromptError('OUTSIDE_WORKSPACE', 'The target file is outside the workspace.', { path: absolutePath })
      }
    }

    const normalized = baseExists ? normalizeNewlines(content, baseNewline) : content
    const expected = baseExists
      ? { kind: 'replaceIfVersion', version: baseVersion }
      : { kind: 'createIfAbsent' }
    const policy = policyFor(rootPath)

    try {
      await fs.writeText(target, normalized, expected, signal, policy)
    } catch (error) {
      const failure = failureOf(error)
      if (failure.code === 'FS_STALE_VERSION' || failure.code === 'FS_ALREADY_EXISTS') {
        throw new PromptError('FS_STALE_VERSION', 'The file changed since it was read.', { path: absolutePath })
      }
      if (!baseExists) {
        let current
        try {
          current = await fs.stat(target)
        } catch {
          current = undefined
        }
        if (current !== undefined && current !== null) {
          throw new PromptError('FS_STALE_VERSION', 'The file already exists.', { path: absolutePath })
        }
      }
      throw asPromptError(error)
    }

    let written
    try {
      written = await fs.readText(target, signal)
    } catch (error) {
      throw new PromptError('VERIFY_FAILED', 'The file was written but could not be read back.', {
        code: failureOf(error).code,
        path: absolutePath,
      })
    }
    const verified = sameUtf8(normalized, written)

    let info
    try {
      info = await fs.stat(target, signal)
    } catch {
      info = undefined
    }
    const bytes = utf8Length(normalized)
    return {
      verified,
      exists: true,
      bytes,
      size: sizeOf(info, bytes),
      mtimeMs: await readMtime(absolutePath),
      version: versionOf(info),
      newline: baseExists ? baseNewline : 'lf',
      tooLarge: bytes > WARN_BYTES,
      warnBytes: WARN_BYTES,
      absolutePath,
    }
  }

  /** Write one workspace prompt file, keep its newline style, then re-read and verify bytes. */
  async function save(payload, signal) {
    const workspace = workspaceById(payload?.workspaceId)
    fileNameOf(payload?.file)
    await ensureDirectory(workspace)
    return saveAt({
      rootPath: workspace.path,
      absolutePath: joinPath(workspace.path, AGENTS_FILE),
      missingCode: 'WORKSPACE_MISSING',
      missingMessage: `The workspace directory is missing: ${workspace.path}`,
      payload,
      signal,
    })
  }

  /** Write the user-global prompt file, keep its newline style, then re-read and verify bytes. */
  async function saveGlobal(payload, signal) {
    requireGlobal()
    return saveAt({
      rootPath: globalRoot,
      absolutePath: globalFile,
      missingCode: 'GLOBAL_MISSING',
      missingMessage: `The DSH home directory is missing: ${globalRoot}`,
      payload,
      signal,
    })
  }

  return { list, read, save, readGlobal, saveGlobal }
}
