// Client half: a sidebar panel entry plus a full `main` page that edits the
// user-global prompt (DSH home AGENTS.md, applied to every DSH session) and
// each registered workspace's AGENTS.md over the plugin's private Connection
// RPC channel. Legacy AGENTS.local.md files are reported but never edited.
window.__ModuleLoader__.load({
  id: 'dsh-workspace-prompts',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'workspace-prompts'
    const PANEL_ID = 'workspace-prompts'
    const CHANNEL = '/workspace-prompts'
    const FILE = 'AGENTS.md'
    const GLOBAL_ID = '__global__'
    const WARN_BYTES = 65536

    const ERROR_CODES = new Set([
      'FORBIDDEN', 'WORKSPACE_MISSING', 'WORKSPACE_UNKNOWN', 'GLOBAL_MISSING',
      'GLOBAL_UNAVAILABLE', 'BAD_FILE', 'BAD_REQUEST', 'OUTSIDE_WORKSPACE',
      'FS_SANDBOX_DENIED', 'SANDBOX_READ_ONLY', 'FS_STALE_VERSION',
      'FS_NOT_FOUND', 'FS_NOT_DIRECTORY', 'FS_NOT_TEXT', 'FS_NOT_REGULAR_FILE',
      'FS_TOO_LARGE', 'FS_PERMISSION_DENIED', 'FS_IO_ERROR', 'FS_ALREADY_EXISTS',
      'FS_ABORTED', 'EACCES', 'EPERM', 'ENOENT', 'ENOTDIR', 'ENOSPC',
      'VERIFY_FAILED', 'NO_CONNECTION', 'UNKNOWN_ENDPOINT', 'INTERNAL',
    ])

    const EN = {
      'panel.label': 'Prompts',
      'panel.title': 'Prompts',
      'panel.subtitle': 'Edit the global custom prompt (applied across DSH) and each registered workspace’s AGENTS.md.',
      'action.refresh': 'Refresh',
      'action.save': 'Save',
      'action.saving': 'Saving…',
      'action.reload': 'Reload',
      'action.new': 'New file',
      'action.retry': 'Retry',
      'list.title': 'Prompts',
      'list.global': 'Global',
      'list.workspaces': 'Workspaces',
      'list.loading': 'Loading prompts…',
      'list.failed': 'Could not load prompts.',
      'list.count': '{n} workspace(s)',
      'global.title': 'Global custom prompt',
      'global.note': 'Stored in the DSH user-global AGENTS.md ($DSH_HOME/AGENTS.md). DSH loads it into every session, so it applies across all of DSH; changes take effect in new or resumed sessions.',
      'global.placeholder': '# Global custom prompt for the whole DSH',
      'editor.loading': 'Loading file…',
      'editor.missingFile': 'This file does not exist yet.',
      'editor.missingHint': 'Create it with a new buffer, then save.',
      'editor.placeholder': '# Instructions for this workspace',
      'editor.label': 'Contents of {file}',
      'badge.legacyLocal': 'legacy',
      'tab.dirty': 'Unsaved',
      'state.exists': 'Exists',
      'state.notCreated': 'Not created',
      'state.missingDir': 'Directory missing',
      'state.existsWith': 'Exists · {size} · {time}',
      'meta.bytes': '{n} bytes',
      'meta.modified': 'Modified {time}',
      'meta.newline': 'Line endings: {value}',
      'meta.newlineValue.crlf': 'CRLF',
      'meta.newlineValue.lf': 'LF',
      'note.legacyLocal': 'A legacy AGENTS.local.md still exists in this workspace. It is left untouched and is no longer edited by this plugin; DSH still loads it as a local overlay.',
      'note.newline': 'Saves keep this file’s original line-ending style.',
      'warning.tooLarge': 'This file is {n} bytes (over 64 KiB). Saving is still allowed.',
      'notice.saveVerified': 'Saved and verified: {n} bytes.',
      'notice.saveUnverified': 'Written, but the read-back check did not match. Reload to confirm.',
      'notice.saveFailed': 'Save failed.',
      'notice.reloadHint': 'Reload to pick up the version on disk.',
      'empty.noWorkspaces': 'No workspaces are registered yet.',
      'empty.select': 'Select a workspace on the left.',
      'empty.hint': 'Workspace entries come from the DSH workspace registry; this page never scans the disk for workspaces.',
      'err.FORBIDDEN': 'This page may only be used from the local owner session.',
      'err.WORKSPACE_MISSING': 'The workspace directory does not exist.',
      'err.WORKSPACE_UNKNOWN': 'This workspace is no longer registered.',
      'err.GLOBAL_MISSING': 'The DSH home directory does not exist.',
      'err.GLOBAL_UNAVAILABLE': 'The global prompt location is not configured.',
      'err.BAD_FILE': 'Only AGENTS.md can be edited.',
      'err.BAD_REQUEST': 'The request was not valid.',
      'err.OUTSIDE_WORKSPACE': 'The target file is outside its directory.',
      'err.FS_SANDBOX_DENIED': 'The sandbox policy denied writing this file.',
      'err.SANDBOX_READ_ONLY': 'The deployment sandbox mode is read-only, so saving is blocked.',
      'err.FS_STALE_VERSION': 'The file changed on disk. Reload before saving again.',
      'err.FS_NOT_FOUND': 'The file does not exist.',
      'err.FS_NOT_DIRECTORY': 'A path component is not a directory.',
      'err.FS_NOT_TEXT': 'The file is not valid UTF-8 text.',
      'err.FS_NOT_REGULAR_FILE': 'The path exists but is not a regular file.',
      'err.FS_TOO_LARGE': 'The file is too large for this operation.',
      'err.FS_PERMISSION_DENIED': 'Permission denied: the file cannot be written. It may be read-only.',
      'err.FS_IO_ERROR': 'The file could not be read or written.',
      'err.FS_ALREADY_EXISTS': 'The file already exists.',
      'err.FS_ABORTED': 'The operation was cancelled.',
      'err.EACCES': 'Permission denied.',
      'err.EPERM': 'The operation is not permitted.',
      'err.ENOENT': 'The path does not exist.',
      'err.ENOTDIR': 'A path component is not a directory.',
      'err.ENOSPC': 'No space is left on the device.',
      'err.VERIFY_FAILED': 'The file was written but could not be read back.',
      'err.NO_CONNECTION': 'The app connection is not ready; reload the page.',
      'err.UNKNOWN_ENDPOINT': 'This page and the plugin version do not match.',
      'err.INTERNAL': 'The file operation failed.',
      'err.generic': 'The operation failed.',
      'err.code': 'Error code: {code}',
    }

    const ZH = {
      'panel.label': '提示词',
      'panel.title': '提示词',
      'panel.subtitle': '编辑全局自定义提示词（作用于整个 DSH）与各已注册工作区的 AGENTS.md。',
      'action.refresh': '刷新',
      'action.save': '保存',
      'action.saving': '保存中…',
      'action.reload': '重新载入',
      'action.new': '新建文件',
      'action.retry': '重试',
      'list.title': '提示词',
      'list.global': '全局',
      'list.workspaces': '工作区',
      'list.loading': '正在载入提示词…',
      'list.failed': '提示词载入失败。',
      'list.count': '{n} 个工作区',
      'global.title': '全局自定义提示词',
      'global.note': '保存在 DSH 用户全局 AGENTS.md（$DSH_HOME/AGENTS.md），DSH 会把它加载到每个会话，作用于整个 DSH；修改在新会话或恢复的会话中生效。',
      'global.placeholder': '# 作用于整个 DSH 的全局自定义提示词',
      'editor.loading': '正在载入文件…',
      'editor.missingFile': '该文件尚未创建。',
      'editor.missingHint': '点击“新建文件”开始输入，保存后创建。',
      'editor.placeholder': '# 在此填写本工作区的提示词',
      'editor.label': '{file} 的内容',
      'badge.legacyLocal': '旧版',
      'tab.dirty': '未保存',
      'state.exists': '已存在',
      'state.notCreated': '未创建',
      'state.missingDir': '目录不存在',
      'state.existsWith': '已存在 · {size} · {time}',
      'meta.bytes': '{n} 字节',
      'meta.modified': '修改于 {time}',
      'meta.newline': '换行：{value}',
      'meta.newlineValue.crlf': 'CRLF',
      'meta.newlineValue.lf': 'LF',
      'note.legacyLocal': '检测到旧版 AGENTS.local.md：内容保留、本插件不再编辑它；DSH 仍会把它作为本地覆盖层加载。',
      'note.newline': '保存时沿用该文件原有的换行风格。',
      'warning.tooLarge': '文件已达 {n} 字节（超过 64 KiB），仍可保存。',
      'notice.saveVerified': '已保存并回读校验通过：{n} 字节。',
      'notice.saveUnverified': '已写入，但回读校验不一致，请重新载入确认。',
      'notice.saveFailed': '保存失败。',
      'notice.reloadHint': '重新载入可获取磁盘上的最新版本。',
      'empty.noWorkspaces': '尚未注册任何工作区。',
      'empty.select': '从左侧选择一个工作区。',
      'empty.hint': '工作区列表来自 DSH 注册表，本页不会扫描磁盘来发现工作区。',
      'err.FORBIDDEN': '本页只允许本机 owner 会话使用。',
      'err.WORKSPACE_MISSING': '工作区目录不存在。',
      'err.WORKSPACE_UNKNOWN': '该工作区已不在注册表中。',
      'err.GLOBAL_MISSING': 'DSH 主目录不存在。',
      'err.GLOBAL_UNAVAILABLE': '未配置全局提示词位置。',
      'err.BAD_FILE': '只能编辑 AGENTS.md。',
      'err.BAD_REQUEST': '请求不合法。',
      'err.OUTSIDE_WORKSPACE': '目标文件不在允许的目录内。',
      'err.FS_SANDBOX_DENIED': '沙箱策略拒绝了这次写入。',
      'err.SANDBOX_READ_ONLY': '当前部署的沙箱模式为只读，无法保存。',
      'err.FS_STALE_VERSION': '文件已在磁盘上被修改，请重新载入后再保存。',
      'err.FS_NOT_FOUND': '文件不存在。',
      'err.FS_NOT_DIRECTORY': '路径中的某一级不是目录。',
      'err.FS_NOT_TEXT': '文件不是有效的 UTF-8 文本。',
      'err.FS_NOT_REGULAR_FILE': '该路径存在但不是常规文件。',
      'err.FS_TOO_LARGE': '文件过大，无法完成该操作。',
      'err.FS_PERMISSION_DENIED': '没有写入权限：文件无法写入，可能已被设为只读。',
      'err.FS_IO_ERROR': '文件读写失败。',
      'err.FS_ALREADY_EXISTS': '文件已存在。',
      'err.FS_ABORTED': '操作已取消。',
      'err.EACCES': '没有访问权限。',
      'err.EPERM': '操作不被允许。',
      'err.ENOENT': '路径不存在。',
      'err.ENOTDIR': '路径中的某一级不是目录。',
      'err.ENOSPC': '磁盘空间不足。',
      'err.VERIFY_FAILED': '文件已写入，但回读失败。',
      'err.NO_CONNECTION': '应用连接尚未就绪，请刷新页面。',
      'err.UNKNOWN_ENDPOINT': '页面与插件版本不匹配。',
      'err.INTERNAL': '文件操作失败。',
      'err.generic': '操作失败。',
      'err.code': '错误码：{code}',
    }

    function utf8Length(text) {
      try {
        return new TextEncoder().encode(text).length
      } catch {
        return unescape(encodeURIComponent(text)).length
      }
    }

    function formatBytes(value) {
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return '—'
      if (value < 1024) return `${value} B`
      const kb = value / 1024
      if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`
      const mb = kb / 1024
      return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`
    }

    function formatTime(milliseconds) {
      if (typeof milliseconds !== 'number' || !Number.isFinite(milliseconds)) return '—'
      try {
        return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
          .format(new Date(milliseconds))
      } catch {
        return new Date(milliseconds).toLocaleString()
      }
    }

    function errorMessage(t, code, detail) {
      const raw = typeof detail === 'string' ? detail.trim() : ''
      if (ERROR_CODES.has(code)) {
        const local = t(`err.${code}`)
        return code === 'INTERNAL' && raw !== '' ? `${local} (${raw})` : local
      }
      return raw === '' ? t('err.generic') : raw
    }

    async function callApi(ctx, endpoint, payload) {
      let connection
      try {
        connection = ctx.get('connection')
      } catch {
        connection = undefined
      }
      const rpc = connection && connection.rpc
      if (!rpc || typeof rpc.call !== 'function') {
        const error = new Error('The connection service is unavailable.')
        error.code = 'NO_CONNECTION'
        throw error
      }
      const result = await rpc.call(CHANNEL, endpoint, payload)
      if (!result || result.ok !== true) {
        const failure = (result && result.error) || {}
        const error = new Error(typeof failure.message === 'string' ? failure.message : 'Request failed.')
        error.code = typeof failure.code === 'string' ? failure.code : 'INTERNAL'
        error.details = failure.details
        throw error
      }
      return result.value
    }

    function PanelIcon(owner) {
      const size = owner && typeof owner.size === 'number' ? owner.size : 16
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        'aria-hidden': 'true',
        style: { display: 'block' },
      },
      h('path', {
        d: 'M7.25 3.75h6.1L17.5 8v11.25a1.5 1.5 0 0 1-1.5 1.5H7.25a1.5 1.5 0 0 1-1.5-1.5V5.25a1.5 1.5 0 0 1 1.5-1.5Z',
        stroke: 'currentColor',
        strokeWidth: 1.4,
        strokeLinejoin: 'round',
      }),
      h('path', {
        d: 'M13.2 4.1v3.5a.9.9 0 0 0 .9.9h3.3',
        stroke: 'currentColor',
        strokeWidth: 1.4,
        strokeLinejoin: 'round',
      }),
      h('path', {
        d: 'M8.6 12.3h6.2M8.6 15.5h4.2',
        stroke: 'currentColor',
        strokeWidth: 1.4,
        strokeLinecap: 'round',
      }))
    }

    function Panel(props) {
      const ctx = props.ctx
      const t = props.t
      const [list, setList] = React.useState(null)
      const [listState, setListState] = React.useState({ loading: true, error: null })
      const [selectedId, setSelectedId] = React.useState(null)
      const [entries, setEntries] = React.useState({})
      const [saving, setSaving] = React.useState(false)
      const [notice, setNotice] = React.useState(null)
      const inFlight = React.useRef(new Set())
      const editorRef = React.useRef(null)
      const mounted = React.useRef(true)
      const key = selectedId === null ? '' : selectedId

      React.useEffect(() => () => { mounted.current = false }, [])

      const refreshList = React.useCallback(async () => {
        setListState({ loading: true, error: null })
        try {
          const value = await callApi(ctx, 'list', {})
          if (!mounted.current) return
          setList(value)
          setListState({ loading: false, error: null })
          setSelectedId(previous => {
            if (previous === GLOBAL_ID) return previous
            if (previous !== null && previous !== undefined && value.workspaces.some(candidate => candidate.id === previous)) return previous
            return GLOBAL_ID
          })
        } catch (error) {
          if (!mounted.current) return
          setListState({ loading: false, error: error.code || 'INTERNAL', errorDetail: error.message })
        }
      }, [ctx])

      const loadEntry = React.useCallback(async (id) => {
        if (!id) return
        if (inFlight.current.has(id)) return
        inFlight.current.add(id)
        setEntries(previous => ({ ...previous, [id]: { ...(previous[id] || {}), loading: true } }))
        try {
          const value = id === GLOBAL_ID
            ? await callApi(ctx, 'global-read', {})
            : await callApi(ctx, 'read', { workspaceId: id, file: FILE })
          if (!mounted.current) return
          setEntries(previous => ({
            ...previous,
            [id]: {
              loading: false,
              loaded: true,
              error: null,
              content: value.content,
              baseExists: value.exists === true,
              baseVersion: value.exists === true ? value.version : null,
              baseNewline: value.newline === 'crlf' ? 'crlf' : 'lf',
              dirty: false,
              status: {
                exists: value.exists === true,
                size: value.size,
                mtimeMs: value.mtimeMs,
                version: value.version,
                newline: value.newline === 'crlf' ? 'crlf' : 'lf',
              },
            },
          }))
        } catch (error) {
          if (!mounted.current) return
          setEntries(previous => ({
            ...previous,
            [id]: { ...(previous[id] || {}), loading: false, loaded: false, error: error.code || 'INTERNAL', errorDetail: error.message },
          }))
        } finally {
          inFlight.current.delete(id)
        }
      }, [ctx])

      React.useEffect(() => { void refreshList() }, [refreshList])

      React.useEffect(() => {
        if (selectedId === null) return
        const entry = entries[selectedId]
        if (entry && (entry.loading || entry.loaded || entry.error)) return
        void loadEntry(selectedId)
      }, [selectedId, entries, loadEntry])

      const isGlobal = selectedId === GLOBAL_ID
      const workspace = list && selectedId !== null && !isGlobal
        ? list.workspaces.find(candidate => candidate.id === selectedId) || null
        : null
      const entry = key === '' ? undefined : entries[key]
      const globalInfo = list && list.global ? list.global : null
      const listed = isGlobal ? globalInfo : (workspace !== null && workspace.files ? workspace.files[FILE] : undefined)
      const status = entry && entry.status ? entry.status : (listed || null)
      const content = entry && typeof entry.content === 'string' ? entry.content : ''
      const bytes = utf8Length(content)
      const dirty = entry ? entry.dirty === true : false
      const canEdit = entry !== undefined && entry.loaded === true
        && (isGlobal || (workspace !== null && workspace.status === 'ok'))
      const canSave = canEdit && !saving && (dirty || (status !== null && status.exists === false))
      const tooLarge = bytes > (list && typeof list.warnBytes === 'number' ? list.warnBytes : WARN_BYTES)

      const updateContent = (event) => {
        const text = event.target.value
        if (key === '') return
        setEntries(previous => {
          const existing = previous[key]
          if (!existing) return previous
          return { ...previous, [key]: { ...existing, content: text, dirty: true } }
        })
        setNotice(null)
      }

      const startCreate = () => {
        if (key === '') return
        setEntries(previous => {
          const existing = previous[key]
          if (!existing) return previous
          return { ...previous, [key]: { ...existing, content: '', dirty: true } }
        })
        setNotice(null)
        setTimeout(() => { if (editorRef.current) editorRef.current.focus() }, 0)
      }

      const reload = () => {
        if (selectedId === null) return
        void loadEntry(selectedId)
      }

      const save = async () => {
        if (!canSave || selectedId === null || !entry || key === '') return
        setSaving(true)
        setNotice(null)
        try {
          const body = {
            content,
            baseExists: entry.baseExists === true,
            baseVersion: entry.baseVersion,
            baseNewline: entry.baseNewline === 'crlf' ? 'crlf' : 'lf',
          }
          const value = isGlobal
            ? await callApi(ctx, 'global-save', body)
            : await callApi(ctx, 'save', { workspaceId: selectedId, file: FILE, ...body })
          if (!mounted.current) return
          const nextStatus = {
            exists: true,
            size: value.size,
            mtimeMs: value.mtimeMs,
            version: value.version,
            newline: value.newline === 'crlf' ? 'crlf' : 'lf',
          }
          setEntries(previous => {
            const existing = previous[key]
            if (!existing) return previous
            return {
              ...previous,
              [key]: {
                ...existing,
                dirty: false,
                status: nextStatus,
                baseExists: true,
                baseVersion: value.version,
                baseNewline: nextStatus.newline,
              },
            }
          })
          setList(previous => {
            if (!previous) return previous
            if (isGlobal) {
              return {
                ...previous,
                global: {
                  ...(previous.global || {}),
                  path: value.absolutePath,
                  exists: true,
                  size: value.size,
                  mtimeMs: value.mtimeMs,
                  version: value.version,
                },
              }
            }
            return {
              ...previous,
              workspaces: previous.workspaces.map(candidate => candidate.id === selectedId
                ? {
                  ...candidate,
                  files: {
                    ...candidate.files,
                    [FILE]: { ...candidate.files[FILE], exists: true, size: value.size, mtimeMs: value.mtimeMs, version: value.version },
                  },
                }
                : candidate),
            }
          })
          setNotice(value.verified
            ? { kind: 'ok', key: 'notice.saveVerified', params: { n: value.bytes } }
            : { kind: 'warn', key: 'notice.saveUnverified', params: {} })
        } catch (error) {
          if (!mounted.current) return
          setNotice({
            kind: error.code === 'FS_STALE_VERSION' ? 'warn' : 'error',
            key: 'notice.saveFailed',
            code: error.code || 'INTERNAL',
            detail: error.message,
          })
        } finally {
          if (mounted.current) setSaving(false)
        }
      }

      const onKeyDown = (event) => {
        if ((event.ctrlKey || event.metaKey) && (event.key === 's' || event.key === 'S')) {
          event.preventDefault()
          void save()
        }
      }

      const selectEntry = (id) => {
        setSelectedId(id)
        setNotice(null)
      }

      const noticeNode = notice
        ? h('div', {
          className: `wp-notice wp-notice-${notice.kind}`,
          role: notice.kind === 'error' ? 'alert' : 'status',
        },
        h('span', { className: 'wp-notice-text' }, t(notice.key, notice.params || {})),
        notice.code
          ? h('span', { className: 'wp-notice-detail' }, `${errorMessage(t, notice.code, notice.detail)} (${t('err.code', { code: notice.code })})`)
          : null)
        : null

      const metaNode = h('div', { className: 'wp-meta' },
        h('span', null, status !== null && status.exists ? t('state.exists') : t('state.notCreated')),
        status !== null && status.exists
          ? h('span', null, t('meta.modified', { time: formatTime(status.mtimeMs) }))
          : null,
        status !== null && status.exists && status.newline
          ? h('span', null, t('meta.newline', { value: t(`meta.newlineValue.${status.newline}`) }))
          : null,
        h('span', { className: 'wp-meta-strong' }, t('meta.bytes', { n: bytes })),
        dirty ? h('span', { className: 'wp-meta-dirty' }, t('tab.dirty')) : null)

      const editorNode = (() => {
        if (!entry) return h('div', { className: 'wp-loading' }, t('editor.loading'))
        if (entry.loading && entry.loaded !== true) return h('div', { className: 'wp-loading' }, t('editor.loading'))
        if (entry.error) {
          return h('div', { className: 'wp-error' },
            h('p', { className: 'wp-error-text' }, errorMessage(t, entry.error, entry.errorDetail)),
            h('button', { type: 'button', className: 'wp-btn', onClick: reload }, t('action.retry')))
        }
        if (!canEdit) return h('div', { className: 'wp-loading' }, t('state.missingDir'))
        if (entry.baseExists !== true && entry.dirty !== true) {
          return h('div', { className: 'wp-create' },
            h('p', { className: 'wp-create-title' }, t('editor.missingFile')),
            h('p', { className: 'wp-hint' }, t('editor.missingHint')),
            h('button', { type: 'button', className: 'wp-btn wp-btn-primary', onClick: startCreate }, t('action.new')))
        }
        return h('textarea', {
          ref: editorRef,
          className: 'wp-textarea',
          value: content,
          rows: 22,
          spellCheck: true,
          placeholder: t(isGlobal ? 'global.placeholder' : 'editor.placeholder'),
          'aria-label': t('editor.label', { file: FILE }),
          onChange: updateContent,
          disabled: !canEdit,
        })
      })()

      const listNode = (() => {
        if (listState.loading && list === null) return h('div', { className: 'wp-list-note' }, t('list.loading'))
        if (listState.error) {
          return h('div', { className: 'wp-list-note' },
            h('p', { className: 'wp-error-text' }, `${t('list.failed')} ${errorMessage(t, listState.error, listState.errorDetail)}`),
            h('button', { type: 'button', className: 'wp-btn', onClick: () => { void refreshList() } }, t('action.retry')))
        }
        if (list === null) return h('div', { className: 'wp-list-note' }, t('empty.noWorkspaces'))

        const globalRow = h('button', {
          type: 'button',
          className: `wp-row${isGlobal ? ' is-active' : ''}`,
          'aria-pressed': isGlobal,
          onClick: () => selectEntry(GLOBAL_ID),
        },
        h('span', { className: 'wp-row-head' },
          h('span', { className: 'wp-row-title' }, t('global.title')),
          globalInfo !== null && (globalInfo.dirMissing || globalInfo.invalid)
            ? h('span', { className: 'wp-row-badge' }, t('state.missingDir'))
            : null),
        h('span', { className: 'wp-row-path', title: globalInfo && globalInfo.path ? globalInfo.path : '' }, globalInfo && globalInfo.path ? globalInfo.path : ''),
        h('span', { className: `wp-row-state${globalInfo === null || globalInfo.dirMissing || globalInfo.invalid ? ' is-missing' : ''}` },
          globalInfo !== null && globalInfo.exists
            ? t('state.existsWith', { size: formatBytes(globalInfo.size), time: formatTime(globalInfo.mtimeMs) })
            : t('state.notCreated')))

        const workspaceRows = list.workspaces.map(candidate => {
          const agents = candidate.files[FILE]
          const active = candidate.id === selectedId
          return h('button', {
            key: candidate.id,
            type: 'button',
            className: `wp-row${active ? ' is-active' : ''}`,
            'aria-pressed': active,
            onClick: () => selectEntry(candidate.id),
          },
          h('span', { className: 'wp-row-head' },
            h('span', { className: 'wp-row-title' }, candidate.title || candidate.path),
            candidate.legacyLocalExists === true
              ? h('span', { className: 'wp-row-tag' }, t('badge.legacyLocal'))
              : null,
            candidate.status === 'ok' ? null : h('span', { className: 'wp-row-badge' }, t('state.missingDir'))),
          h('span', { className: 'wp-row-path', title: candidate.path }, candidate.path),
          h('span', { className: `wp-row-state${candidate.status === 'ok' ? '' : ' is-missing'}` },
            candidate.status !== 'ok'
              ? t('state.missingDir')
              : agents && agents.exists
                ? t('state.existsWith', { size: formatBytes(agents.size), time: formatTime(agents.mtimeMs) })
                : t('state.notCreated')))
        })

        return h('div', { className: 'wp-rows' },
          h('p', { className: 'wp-section-label' }, t('list.global')),
          globalRow,
          h('p', { className: 'wp-section-label' }, t('list.workspaces')),
          list.workspaces.length === 0
            ? h('p', { className: 'wp-list-note-inline' }, t('empty.noWorkspaces'))
            : workspaceRows,
          h('p', { className: 'wp-list-foot' }, t('list.count', { n: list.workspaces.length })))
      })()

      const mainNode = (() => {
        if (selectedId === null) {
          return h('div', { className: 'wp-empty' },
            h('p', { className: 'wp-empty-title' }, t('empty.select')),
            h('p', { className: 'wp-hint' }, t('empty.hint')))
        }
        const path = isGlobal
          ? (globalInfo && globalInfo.path ? globalInfo.path : '')
          : (workspace !== null ? workspace.path : '')
        if (!isGlobal && workspace === null) {
          return h('div', { className: 'wp-empty' },
            h('p', { className: 'wp-empty-title' }, list && list.workspaces.length === 0 ? t('empty.noWorkspaces') : t('empty.select')),
            h('p', { className: 'wp-hint' }, t('empty.hint')))
        }
        const legacyNode = !isGlobal && workspace !== null && workspace.legacyLocalExists === true
          ? h('p', { className: 'wp-note' }, t('note.legacyLocal'))
          : null
        const globalNoteNode = isGlobal ? h('p', { className: 'wp-note' }, t('global.note')) : null
        return h('div', { className: 'wp-card' },
          h('div', { className: 'wp-card-head' },
            h('div', { className: 'wp-card-title' },
              h('span', { className: 'wp-card-path', title: path }, path),
              metaNode)),
          globalNoteNode,
          legacyNode,
          tooLarge ? h('p', { className: 'wp-warn' }, t('warning.tooLarge', { n: bytes })) : null,
          editorNode,
          h('div', { className: 'wp-actions' },
            h('div', { className: 'wp-actions-left' },
              h('span', { className: 'wp-hint' }, t('note.newline'))),
            h('div', { className: 'wp-actions-right' },
              h('button', { type: 'button', className: 'wp-btn', onClick: reload, disabled: saving || !canEdit }, t('action.reload')),
              h('button', { type: 'button', className: 'wp-btn wp-btn-primary', onClick: () => { void save() }, disabled: !canSave }, saving ? t('action.saving') : t('action.save')))))
      })()

      return h('section', { className: 'wp-page', onKeyDown },
        h('style', null, CSS),
        h('header', { className: 'wp-header' },
          h('div', null,
            h('h1', { className: 'wp-title' }, t('panel.title')),
            h('p', { className: 'wp-subtitle' }, t('panel.subtitle'))),
          h('button', {
            type: 'button',
            className: 'wp-btn',
            onClick: () => { void refreshList() },
            disabled: listState.loading,
          }, t('action.refresh'))),
        noticeNode,
        h('div', { className: 'wp-body' },
          h('aside', { className: 'wp-list', 'aria-label': t('list.title') }, listNode),
          h('div', { className: 'wp-main' }, mainNode)))
    }

    const CSS = `
.wp-page {
  box-sizing: border-box;
  height: 100%;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 24px 28px 36px;
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 1.5;
}
.wp-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; }
.wp-title { margin: 0; font-size: 16px; font-weight: 600; }
.wp-subtitle { margin: 4px 0 0; color: var(--dsw-alias-label-secondary); font-size: 12px; }
.wp-body {
  display: grid;
  grid-template-columns: minmax(220px, 300px) minmax(0, 1fr);
  gap: 16px;
  align-items: start;
  min-height: 0;
  flex: 1;
}
.wp-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 6px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1);
  min-width: 0;
}
.wp-rows { display: flex; flex-direction: column; gap: 2px; }
.wp-section-label {
  margin: 8px 10px 2px;
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--dsw-alias-label-secondary);
}
.wp-row {
  appearance: none;
  display: flex;
  flex-direction: column;
  gap: 2px;
  width: 100%;
  min-width: 0;
  padding: 9px 10px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.wp-row:hover { background: var(--dsw-alias-bg-layer-2); }
.wp-row.is-active { background: var(--dsw-alias-bg-layer-2); box-shadow: inset 2px 0 0 var(--dsw-alias-brand-primary); }
.wp-row-head { display: flex; align-items: center; gap: 6px; min-width: 0; }
.wp-row-title { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wp-row-tag {
  flex: none;
  padding: 0 5px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 4px;
  font-size: 10px;
  color: var(--dsw-alias-label-secondary);
}
.wp-row-badge {
  flex: none;
  padding: 0 5px;
  border-radius: 4px;
  font-size: 10px;
  color: var(--dsw-alias-state-error-primary);
  border: 1px solid var(--dsw-alias-state-error-primary);
}
.wp-row-path {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
  color: var(--dsw-alias-label-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.wp-row-state { font-size: 11px; color: var(--dsw-alias-label-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wp-row-state.is-missing { color: var(--dsw-alias-state-error-primary); }
.wp-list-note { padding: 12px 10px; display: flex; flex-direction: column; gap: 8px; color: var(--dsw-alias-label-secondary); font-size: 12px; }
.wp-list-note-inline { margin: 2px 10px 6px; color: var(--dsw-alias-label-secondary); font-size: 11px; }
.wp-list-foot { margin: 8px 10px 4px; font-size: 11px; color: var(--dsw-alias-label-secondary); }
.wp-main { min-width: 0; }
.wp-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1);
}
.wp-card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; flex-wrap: wrap; }
.wp-card-title { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.wp-card-path {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
  color: var(--dsw-alias-label-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 60ch;
}
.wp-meta { display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: 11px; color: var(--dsw-alias-label-secondary); }
.wp-meta-strong { color: var(--dsw-alias-label-primary); }
.wp-meta-dirty { color: var(--dsw-alias-state-warn-primary); }
.wp-note {
  margin: 0;
  padding: 8px 10px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 7px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
}
.wp-warn {
  margin: 0;
  padding: 8px 10px;
  border: 1px solid var(--dsw-alias-state-warn-primary);
  border-radius: 7px;
  color: var(--dsw-alias-state-warn-primary);
  font-size: 12px;
}
.wp-textarea {
  box-sizing: border-box;
  width: 100%;
  min-height: 320px;
  padding: 12px 14px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  line-height: 1.65;
  resize: vertical;
  outline: none;
}
.wp-textarea:focus { border-color: var(--dsw-alias-brand-primary); }
.wp-textarea::placeholder { color: var(--dsw-alias-label-secondary); }
.wp-loading { padding: 28px 10px; color: var(--dsw-alias-label-secondary); font-size: 12px; }
.wp-error { display: flex; flex-direction: column; gap: 8px; align-items: flex-start; padding: 12px 0; }
.wp-error-text { margin: 0; color: var(--dsw-alias-state-error-primary); font-size: 12px; }
.wp-create {
  display: flex;
  flex-direction: column;
  gap: 6px;
  align-items: flex-start;
  padding: 22px 16px;
  border: 1px dashed var(--dsw-alias-border-l2);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-2);
}
.wp-create-title { margin: 0; font-weight: 600; }
.wp-hint { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 11px; }
.wp-actions { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.wp-actions-left { min-width: 0; }
.wp-actions-right { display: flex; gap: 8px; }
.wp-btn {
  appearance: none;
  padding: 6px 12px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 7px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  cursor: pointer;
}
.wp-btn:hover:not(:disabled) { border-color: var(--dsw-alias-border-l2); }
.wp-btn:disabled { opacity: 0.5; cursor: default; }
.wp-btn-primary { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); background: transparent; }
.wp-notice {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 10px;
  padding: 8px 12px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-1);
  font-size: 12px;
}
.wp-notice-ok { color: var(--dsw-alias-state-success-primary); border-color: var(--dsw-alias-state-success-primary); }
.wp-notice-warn { color: var(--dsw-alias-state-warn-primary); border-color: var(--dsw-alias-state-warn-primary); }
.wp-notice-error { color: var(--dsw-alias-state-error-primary); border-color: var(--dsw-alias-state-error-primary); }
.wp-notice-detail { color: var(--dsw-alias-label-secondary); }
.wp-empty { padding: 40px 8px; display: flex; flex-direction: column; gap: 6px; }
.wp-empty-title { margin: 0; font-weight: 600; }
@media (max-width: 860px) {
  .wp-page { padding: 18px 16px 28px; }
  .wp-body { grid-template-columns: minmax(0, 1fr); }
  .wp-card-path { max-width: 100%; }
}
`

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        const locale = ctx.locale
        const t = locale.bind(NS)
        ctx.effect(() => locale.register(NS, { en: EN, zh: ZH }), 'workspace-prompts: dictionaries')

        const Page = props => h(Panel, Object.assign({}, props, { ctx }))

        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 5,
          label: () => t('panel.label'),
          locale: NS,
        }, PanelIcon))

        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
          locale: NS,
          inject: () => ({ t }),
        }, Page))

        ctx.effect(() => () => {
          try {
            const layout = ctx.get('layout')
            const panelInfo = layout && layout.panelInfo
            const active = panelInfo && typeof panelInfo.getSnapshot === 'function'
              ? panelInfo.getSnapshot().activePanelId
              : undefined
            if (active === PANEL_ID) layout.selectPanel(null)
          } catch {
            // The shell may already be tearing down; nothing else to clean.
          }
        }, 'workspace-prompts: close active panel on unload')
      },
    }
  },
})
