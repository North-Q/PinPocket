import { contextBridge } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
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

const api: InventoryApi = {
  minimizeWindow: () => electronAPI.ipcRenderer.invoke('window:minimize'),
  toggleMaximizeWindow: () => electronAPI.ipcRenderer.invoke('window:toggle-maximize'),
  closeWindow: () => electronAPI.ipcRenderer.invoke('window:close'),
  getState: () => electronAPI.ipcRenderer.invoke('inventory:get-state'),
  resetAll: () => electronAPI.ipcRenderer.invoke('inventory:reset-all'),
  resetWarning: () => electronAPI.ipcRenderer.invoke('inventory:reset-warning'),
  clearLogs: () => electronAPI.ipcRenderer.invoke('inventory:clear-logs'),
  setHistoryLimit: (payload) => electronAPI.ipcRenderer.invoke('inventory:set-history-limit', payload),
  batchAdjust: (payload) => electronAPI.ipcRenderer.invoke('inventory:batch-adjust', payload),
  adjustSingle: (payload) => electronAPI.ipcRenderer.invoke('inventory:adjust-single', payload),
  batchConsume: (payload) => electronAPI.ipcRenderer.invoke('inventory:batch-consume', payload),
  setCustomThreshold: (payload) =>
    electronAPI.ipcRenderer.invoke('inventory:set-custom-threshold', payload),
  setGlobalThreshold: (threshold) =>
    electronAPI.ipcRenderer.invoke('inventory:set-global-threshold', threshold),
  getRecentLogs: (limit) => electronAPI.ipcRenderer.invoke('inventory:get-recent-logs', limit),
  undoLog: (payload) => electronAPI.ipcRenderer.invoke('inventory:undo-log', payload),
  exportData: () => electronAPI.ipcRenderer.invoke('inventory:export-data'),
  importData: () => electronAPI.ipcRenderer.invoke('inventory:import-data'),
  pickBackupDirectory: () => electronAPI.ipcRenderer.invoke('inventory:pick-backup-directory'),
  setBackupSettings: (payload) => electronAPI.ipcRenderer.invoke('inventory:set-backup-settings', payload),
  backupNow: () => electronAPI.ipcRenderer.invoke('inventory:backup-now')
}

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
