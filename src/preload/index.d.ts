import { ElectronAPI } from '@electron-toolkit/preload'
import type { AppData, BackupFrequency, CommandResult, LogEntry } from '../shared/inventory'

interface CommandResultWithPath extends CommandResult {
  path?: string
}

interface InventoryApi {
  minimizeWindow: () => Promise<void>
  toggleMaximizeWindow: () => Promise<void>
  closeWindow: () => Promise<void>
  getState: () => Promise<AppData>
  resetAll: () => Promise<CommandResult>
  resetWarning: () => Promise<CommandResult>
  clearLogs: () => Promise<CommandResult>
  setHistoryLimit: (payload: { historyLimit: number | null }) => Promise<CommandResult>
  batchAdjust: (payload: { items: Record<string, number> }) => Promise<CommandResult>
  adjustSingle: (payload: { code: string; delta: number }) => Promise<CommandResult>
  batchConsume: (payload: { items: Record<string, number> }) => Promise<CommandResult>
  setCustomThreshold: (payload: { code: string; threshold: number | null }) => Promise<CommandResult>
  setGlobalThreshold: (threshold: number) => Promise<CommandResult>
  getRecentLogs: (limit?: number | null) => Promise<LogEntry[]>
  undoLog: (payload: { logId: string }) => Promise<CommandResult>
  exportData: () => Promise<CommandResultWithPath>
  importData: () => Promise<CommandResult>
  pickBackupDirectory: () => Promise<CommandResultWithPath>
  setBackupSettings: (payload: {
    enabled: boolean
    directory: string
    frequency: BackupFrequency
  }) => Promise<CommandResult>
  backupNow: () => Promise<CommandResultWithPath>
}

declare global {
  interface Window {
    electron: ElectronAPI
    api: InventoryApi
  }
}

export {}

