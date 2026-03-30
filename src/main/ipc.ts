import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { BrowserWindow, dialog, ipcMain } from 'electron'
import { storageService } from './storage'
import type { AppData, BackupFrequency, CommandResult, LogEntry } from '../shared/inventory'

interface SingleAdjustPayload {
  code: string
  delta: number
}

interface BatchConsumePayload {
  items: Record<string, number>
}

interface BatchAdjustPayload {
  items: Record<string, number>
}

interface CustomThresholdPayload {
  code: string
  threshold: number | null
}

interface UndoPayload {
  logId: string
}

interface HistoryLimitPayload {
  historyLimit: number | null
}

interface BackupSettingsPayload {
  enabled: boolean
  directory: string
  frequency: BackupFrequency
}

const GLOBAL_THRESHOLD_KEY = '__GLOBAL__'
const SCHEDULE_CHECK_INTERVAL_MS = 60 * 1000

const UNDOABLE_LOG_TYPES = new Set([
  'single_adjust',
  'batch_consume',
  'batch_adjust',
  'threshold_update',
  'reset_all',
  'reset_warning'
])
let backupScheduleTimer: ReturnType<typeof setInterval> | null = null

function getCycleStart(date: Date, frequency: BackupFrequency): Date {
  if (frequency === 'monthly') {
    return new Date(date.getFullYear(), date.getMonth(), 1, 0, 0, 0, 0)
  }

  if (frequency === 'weekly') {
    const day = date.getDay()
    const offsetToMonday = (day + 6) % 7
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() - offsetToMonday, 0, 0, 0, 0)
  }

  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0)
}

function addCycle(base: Date, frequency: BackupFrequency): Date {
  if (frequency === 'monthly') {
    return new Date(base.getFullYear(), base.getMonth() + 1, 1, 0, 0, 0, 0)
  }

  if (frequency === 'weekly') {
    return new Date(base.getFullYear(), base.getMonth(), base.getDate() + 7, 0, 0, 0, 0)
  }

  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + 1, 0, 0, 0, 0)
}

function toIsoSafe(date: Date): string {
  return date.toISOString()
}

function getNextBoundaryAfter(reference: Date, frequency: BackupFrequency): Date {
  const cycleStart = getCycleStart(reference, frequency)
  const nextBoundary = addCycle(cycleStart, frequency)
  if (nextBoundary.getTime() <= reference.getTime()) {
    return addCycle(nextBoundary, frequency)
  }

  return nextBoundary
}

async function runBackupNowAndMark(): Promise<string> {
  const snapshot = storageService.getSnapshot()
  const backupPath = await storageService.writeBackupFile(snapshot.settings.backup.directory)
  const now = new Date()
  const nextBackupAt = getNextBoundaryAfter(now, snapshot.settings.backup.frequency)

  storageService.applyMutation((draft) => {
    draft.settings.backup.lastBackupAt = toIsoSafe(now)
    draft.settings.backup.nextBackupAt = toIsoSafe(nextBackupAt)
  })

  return backupPath
}

async function maybeRunScheduledBackup(): Promise<void> {
  const snapshot = storageService.getSnapshot()
  const backup = snapshot.settings.backup

  if (!backup.enabled) {
    return
  }

  const now = new Date()
  if (!backup.nextBackupAt) {
    const nextBackupAt = getNextBoundaryAfter(now, backup.frequency)
    storageService.applyMutation((draft) => {
      draft.settings.backup.nextBackupAt = toIsoSafe(nextBackupAt)
    })
    return
  }

  const scheduledAt = new Date(backup.nextBackupAt)
  if (!Number.isFinite(scheduledAt.getTime()) || now.getTime() < scheduledAt.getTime()) {
    return
  }

  await runBackupNowAndMark()
}

function resetBackupScheduler(): void {
  if (backupScheduleTimer) {
    clearInterval(backupScheduleTimer)
    backupScheduleTimer = null
  }

  const snapshot = storageService.getSnapshot()
  if (!snapshot.settings.backup.enabled) {
    return
  }

  if (!snapshot.settings.backup.nextBackupAt) {
    const nextBackupAt = getNextBoundaryAfter(new Date(), snapshot.settings.backup.frequency)
    storageService.applyMutation((draft) => {
      draft.settings.backup.nextBackupAt = toIsoSafe(nextBackupAt)
    })
  }

  backupScheduleTimer = setInterval(() => {
    void maybeRunScheduledBackup().catch(() => undefined)
  }, SCHEDULE_CHECK_INTERVAL_MS)

  void maybeRunScheduledBackup().catch(() => undefined)
}

function canApplyDelta(data: AppData, details: Record<string, number>): boolean {
  return Object.entries(details).every(([code, delta]) => {
    const item = data.inventory[code]
    if (!item) {
      return false
    }

    return item.count + delta >= 0
  })
}

function applyDelta(data: AppData, details: Record<string, number>): void {
  for (const [code, delta] of Object.entries(details)) {
    data.inventory[code].count += delta
  }
}

function parseThresholdValue(value: number | undefined): number | null {
  if (value === undefined || value === -1) {
    return null
  }

  return value
}

function inferPreviousThreshold(logs: LogEntry[], targetLogId: string, code: string): number | null {
  const targetIndex = logs.findIndex((log) => log.id === targetLogId)
  if (targetIndex < 0) {
    return null
  }

  for (let index = targetIndex + 1; index < logs.length; index += 1) {
    const log = logs[index]
    if (log.type !== 'threshold_update') {
      continue
    }

    if (log.thresholdChange?.code === code) {
      return log.thresholdChange.to
    }

    if (Object.prototype.hasOwnProperty.call(log.details, code)) {
      return parseThresholdValue(log.details[code])
    }
  }

  return null
}

function inferPreviousGlobalThreshold(logs: LogEntry[], targetLogId: string, fallbackValue: number): number {
  const targetIndex = logs.findIndex((log) => log.id === targetLogId)
  if (targetIndex < 0) {
    return fallbackValue
  }

  for (let index = targetIndex + 1; index < logs.length; index += 1) {
    const log = logs[index]
    if (log.type !== 'threshold_update') {
      continue
    }

    if (log.thresholdChange?.code === GLOBAL_THRESHOLD_KEY && log.thresholdChange.to !== null) {
      return log.thresholdChange.to
    }

    if (Object.prototype.hasOwnProperty.call(log.details, GLOBAL_THRESHOLD_KEY)) {
      const value = log.details[GLOBAL_THRESHOLD_KEY]
      if (Number.isFinite(value)) {
        return value
      }
    }
  }

  return fallbackValue
}

export function registerIpcHandlers(): void {
  resetBackupScheduler()

  ipcMain.handle('window:minimize', (event) => {
    BrowserWindow.fromWebContents(event.sender)?.minimize()
  })

  ipcMain.handle('window:toggle-maximize', (event) => {
    const targetWindow = BrowserWindow.fromWebContents(event.sender)
    if (!targetWindow) {
      return
    }

    if (targetWindow.isMaximized()) {
      targetWindow.unmaximize()
      return
    }

    targetWindow.maximize()
  })

  ipcMain.handle('window:close', (event) => {
    BrowserWindow.fromWebContents(event.sender)?.close()
  })

  ipcMain.handle('inventory:get-state', () => {
    return storageService.getSnapshot()
  })

  ipcMain.handle('inventory:reset-all', (): CommandResult => {
    const snapshot = storageService.getSnapshot()
    const details: Record<string, number> = {}

    for (const [code, item] of Object.entries(snapshot.inventory)) {
      const delta = 1000 - item.count
      if (delta !== 0) {
        details[code] = delta
      }
    }

    storageService.applyMutation((draft) => {
      for (const item of Object.values(draft.inventory)) {
        item.count = 1000
      }
    })

    const logId = storageService.appendLog({
      type: 'reset_all',
      details
    })

    return { ok: true, logId }
  })

  ipcMain.handle('inventory:reset-warning', (): CommandResult => {
    const snapshot = storageService.getSnapshot()
    const details: Record<string, number> = {
      [GLOBAL_THRESHOLD_KEY]: snapshot.settings.globalThreshold
    }

    for (const [code, item] of Object.entries(snapshot.inventory)) {
      details[code] = item.customThreshold ?? -1
    }

    storageService.applyMutation((draft) => {
      draft.settings.globalThreshold = 500
      for (const item of Object.values(draft.inventory)) {
        item.customThreshold = null
      }
    })

    const logId = storageService.appendLog({
      type: 'reset_warning',
      details
    })

    return { ok: true, logId }
  })

  ipcMain.handle('inventory:clear-logs', (): CommandResult => {
    storageService.applyMutation((draft) => {
      draft.logs = []
    })

    return { ok: true }
  })

  ipcMain.handle('inventory:set-history-limit', (_, payload: HistoryLimitPayload): CommandResult => {
    const rawLimit = payload?.historyLimit
    if (rawLimit !== null && (!Number.isFinite(rawLimit) || rawLimit <= 0 || !Number.isInteger(rawLimit))) {
      return { ok: false, message: '历史记录条数必须是正整数，或选择无限。' }
    }

    storageService.applyMutation((draft) => {
      draft.settings.historyLimit = rawLimit === null ? null : rawLimit
      if (draft.settings.historyLimit !== null) {
        draft.logs = draft.logs.slice(0, draft.settings.historyLimit)
      }
    })

    return { ok: true }
  })

  ipcMain.handle('inventory:set-backup-settings', (_, payload: BackupSettingsPayload): CommandResult => {
    if (!payload || typeof payload.directory !== 'string' || payload.directory.trim() === '') {
      return { ok: false, message: '请选择有效的备份目录。' }
    }

    if (!['daily', 'weekly', 'monthly'].includes(payload.frequency)) {
      return { ok: false, message: '备份频率不正确。' }
    }

    const now = new Date()
    const nextBackupAt = getNextBoundaryAfter(now, payload.frequency)

    storageService.applyMutation((draft) => {
      draft.settings.backup.enabled = Boolean(payload.enabled)
      draft.settings.backup.directory = payload.directory.trim()
      draft.settings.backup.frequency = payload.frequency
      draft.settings.backup.nextBackupAt = payload.enabled ? toIsoSafe(nextBackupAt) : null
    })

    resetBackupScheduler()
    return { ok: true }
  })

  ipcMain.handle('inventory:pick-backup-directory', async () => {
    const result = await dialog.showOpenDialog({
      title: '选择备份目录',
      defaultPath: storageService.getDefaultBackupDirectory(),
      properties: ['openDirectory', 'createDirectory']
    })

    if (result.canceled || result.filePaths.length === 0) {
      return { ok: false, message: '已取消选择目录。' }
    }

    return { ok: true, path: result.filePaths[0] }
  })

  ipcMain.handle('inventory:backup-now', async () => {
    try {
      const path = await runBackupNowAndMark()
      return { ok: true, path }
    } catch {
      return { ok: false, message: '手动备份失败，请检查目录权限。' }
    }
  })

  ipcMain.handle('inventory:export-data', async () => {
    const now = new Date()
    const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`
    const defaultFileName = `pinpocket-export-${stamp}.json`
    const result = await dialog.showSaveDialog({
      title: '导出全部数据',
      defaultPath: join(storageService.getDefaultBackupDirectory(), defaultFileName),
      filters: [{ name: 'JSON', extensions: ['json'] }]
    })

    if (result.canceled || !result.filePath) {
      return { ok: false, message: '已取消导出。' }
    }

    try {
      await storageService.exportToFile(result.filePath)
      return { ok: true, path: result.filePath }
    } catch {
      return { ok: false, message: '导出失败，请稍后再试。' }
    }
  })

  ipcMain.handle('inventory:import-data', async (): Promise<CommandResult> => {
    const pickResult = await dialog.showOpenDialog({
      title: '导入数据文件',
      defaultPath: storageService.getDefaultBackupDirectory(),
      properties: ['openFile'],
      filters: [{ name: 'JSON', extensions: ['json'] }]
    })

    if (pickResult.canceled || pickResult.filePaths.length === 0) {
      return { ok: false, message: '已取消导入。' }
    }

    try {
      const content = await fs.readFile(pickResult.filePaths[0], 'utf-8')
      const parsed = JSON.parse(content) as unknown
      await storageService.replaceAll(parsed)
      resetBackupScheduler()
      return { ok: true }
    } catch {
      return { ok: false, message: '导入失败，文件内容可能不是有效的完整数据。' }
    }
  })

  ipcMain.handle('inventory:adjust-single', (_, payload: SingleAdjustPayload): CommandResult => {
    if (!payload || !payload.code || payload.delta === 0) {
      return { ok: false, message: '操作无效。' }
    }

    const snapshot = storageService.getSnapshot()
    const details = { [payload.code.toUpperCase()]: payload.delta }

    if (!canApplyDelta(snapshot, details)) {
      return { ok: false, message: '豆豆不足啦，不能再扣减了。' }
    }

    storageService.applyMutation((draft) => {
      applyDelta(draft, details)
    })

    const logId = storageService.appendLog({
      type: 'single_adjust',
      details
    })

    return { ok: true, logId }
  })

  ipcMain.handle('inventory:batch-consume', (_, payload: BatchConsumePayload): CommandResult => {
    if (!payload || !payload.items || Object.keys(payload.items).length === 0) {
      return { ok: false, message: '调色盘还是空的哦。' }
    }

    const details = Object.fromEntries(
      Object.entries(payload.items)
        .map(([code, quantity]) => [code.toUpperCase(), -Math.abs(Math.floor(quantity))])
        .filter(([, delta]) => delta !== 0)
    )

    if (Object.keys(details).length === 0) {
      return { ok: false, message: '还没有可消耗的数量。' }
    }

    const snapshot = storageService.getSnapshot()
    if (!canApplyDelta(snapshot, details)) {
      return { ok: false, message: '有些颜色库存不够啦，请再检查一下。' }
    }

    storageService.applyMutation((draft) => {
      applyDelta(draft, details)
    })

    const logId = storageService.appendLog({
      type: 'batch_consume',
      details
    })

    return { ok: true, logId }
  })

  ipcMain.handle('inventory:batch-adjust', (_, payload: BatchAdjustPayload): CommandResult => {
    if (!payload || !payload.items || Object.keys(payload.items).length === 0) {
      return { ok: false, message: '调色盘还是空的哦。' }
    }

    const details = Object.fromEntries(
      Object.entries(payload.items)
        .map(([code, delta]) => [code.toUpperCase(), Math.trunc(delta)])
        .filter(([, delta]) => delta !== 0)
    )

    if (Object.keys(details).length === 0) {
      return { ok: false, message: '还没有可提交的调整。' }
    }

    const snapshot = storageService.getSnapshot()
    if (!canApplyDelta(snapshot, details)) {
      return { ok: false, message: '豆豆不足啦，先调整后再提交吧。' }
    }

    storageService.applyMutation((draft) => {
      applyDelta(draft, details)
    })

    const logId = storageService.appendLog({
      type: 'batch_adjust',
      details
    })

    return { ok: true, logId }
  })

  ipcMain.handle('inventory:set-custom-threshold', (_, payload: CustomThresholdPayload): CommandResult => {
    if (!payload || !payload.code) {
      return { ok: false, message: '色号不能为空。' }
    }

    const code = payload.code.toUpperCase()
    const snapshot = storageService.getSnapshot()
    if (!snapshot.inventory[code]) {
      return { ok: false, message: '找不到这个色号。' }
    }

    const previousThreshold = snapshot.inventory[code].customThreshold

    if (payload.threshold !== null && (!Number.isFinite(payload.threshold) || payload.threshold < 0)) {
      return { ok: false, message: '请输入有效的预警线。' }
    }

    const normalized = payload.threshold === null ? null : Math.floor(payload.threshold)

    storageService.applyMutation((draft) => {
      draft.inventory[code].customThreshold = normalized
    })

    storageService.appendLog({
      type: 'threshold_update',
      details: {
        [code]: normalized ?? -1
      },
      thresholdChange: {
        code,
        from: previousThreshold,
        to: normalized
      }
    })

    return { ok: true }
  })

  ipcMain.handle('inventory:set-global-threshold', (_, threshold: number): CommandResult => {
    if (!Number.isFinite(threshold) || threshold < 0) {
      return { ok: false, message: '请输入有效阈值。' }
    }

    const nextValue = Math.max(0, Math.floor(threshold))
    const previousValue = storageService.getSnapshot().settings.globalThreshold

    storageService.applyMutation((draft) => {
      draft.settings.globalThreshold = nextValue
    })

    storageService.appendLog({
      type: 'threshold_update',
      details: {
        [GLOBAL_THRESHOLD_KEY]: nextValue
      },
      thresholdChange: {
        code: GLOBAL_THRESHOLD_KEY,
        from: previousValue,
        to: nextValue
      }
    })

    return { ok: true }
  })

  ipcMain.handle('inventory:get-recent-logs', (_, limit?: number | null) => {
    const snapshot = storageService.getSnapshot()

    if (limit === undefined || limit === null) {
      return snapshot.logs
    }

    const normalized = Math.max(1, Math.floor(limit))
    return snapshot.logs.slice(0, normalized)
  })

  ipcMain.handle('inventory:undo-log', (_, payload: UndoPayload): CommandResult => {
    if (!payload?.logId) {
      return { ok: false, message: '没有可撤回的记录。' }
    }

    const snapshot = storageService.getSnapshot()
    const target = snapshot.logs.find((log) => log.id === payload.logId)

    if (!target) {
      return { ok: false, message: '这条记录已经找不到啦。' }
    }

    if (target.undone) {
      return { ok: false, message: '这条记录已经撤回过啦。' }
    }

    if (target.type === 'threshold_update') {
      const thresholdCode =
        target.thresholdChange?.code ??
        Object.keys(target.details).find((code) => Object.prototype.hasOwnProperty.call(target.details, code))
      if (!thresholdCode) {
        return { ok: false, message: '这条预警线记录缺少可撤回信息。' }
      }

      if (thresholdCode === GLOBAL_THRESHOLD_KEY) {
        const previousGlobalValue =
          target.thresholdChange?.from ?? inferPreviousGlobalThreshold(snapshot.logs, payload.logId, 500)

        storageService.applyMutation((draft) => {
          draft.settings.globalThreshold = previousGlobalValue ?? 500

          const logIndex = draft.logs.findIndex((log) => log.id === payload.logId)
          if (logIndex >= 0) {
            draft.logs[logIndex].undone = true
          }
        })

        storageService.appendLog({
          type: 'undo',
          details: {}
        })

        return { ok: true }
      }

      const previousValue =
        target.thresholdChange?.from ?? inferPreviousThreshold(snapshot.logs, payload.logId, thresholdCode)

      storageService.applyMutation((draft) => {
        if (!draft.inventory[thresholdCode]) {
          return
        }

        draft.inventory[thresholdCode].customThreshold = previousValue

        const logIndex = draft.logs.findIndex((log) => log.id === payload.logId)
        if (logIndex >= 0) {
          draft.logs[logIndex].undone = true
        }
      })

      storageService.appendLog({
        type: 'undo',
        details: {}
      })

      return { ok: true }
    }

    if (target.type === 'reset_warning') {
      storageService.applyMutation((draft) => {
        const previousGlobal = target.details[GLOBAL_THRESHOLD_KEY]
        draft.settings.globalThreshold = Number.isFinite(previousGlobal) ? Math.max(0, previousGlobal) : 500

        for (const [code, item] of Object.entries(draft.inventory)) {
          const value = target.details[code]
          if (value === undefined) {
            continue
          }

          item.customThreshold = value === -1 ? null : Math.max(0, Math.trunc(value))
        }

        const logIndex = draft.logs.findIndex((log) => log.id === payload.logId)
        if (logIndex >= 0) {
          draft.logs[logIndex].undone = true
        }
      })

      storageService.appendLog({
        type: 'undo',
        details: {}
      })

      return { ok: true }
    }

    if (!UNDOABLE_LOG_TYPES.has(target.type)) {
      return { ok: false, message: '这条记录暂时不支持撤回。' }
    }

    const inverseDetails = Object.fromEntries(
      Object.entries(target.details).map(([code, delta]) => [code, -delta])
    )

    if (!canApplyDelta(snapshot, inverseDetails)) {
      return { ok: false, message: '当前库存状态下无法撤回这一步。' }
    }

    storageService.applyMutation((draft) => {
      applyDelta(draft, inverseDetails)

      const logIndex = draft.logs.findIndex((log) => log.id === payload.logId)
      if (logIndex >= 0) {
        draft.logs[logIndex].undone = true
      }
    })

    storageService.appendLog({
      type: 'undo',
      details: inverseDetails
    })

    return { ok: true }
  })
}













