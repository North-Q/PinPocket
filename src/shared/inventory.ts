export type ThemeName = 'pink-dream'
export type BackupFrequency = 'daily' | 'weekly' | 'monthly'

export interface BackupSettings {
  enabled: boolean
  directory: string
  frequency: BackupFrequency
  lastBackupAt: string | null
  nextBackupAt: string | null
}

export interface InventoryItem {
  rgb: [number, number, number]
  count: number
  customThreshold: number | null
}

export interface Settings {
  globalThreshold: number
  theme: ThemeName
  historyLimit: number | null
  backup: BackupSettings
}

export type LogType =
  | 'single_adjust'
  | 'batch_consume'
  | 'batch_adjust'
  | 'threshold_update'
  | 'reset_all'
  | 'reset_warning'
  | 'undo'

export interface LogEntry {
  id: string
  type: LogType
  details: Record<string, number>
  timestamp: string
  undone?: boolean
  thresholdChange?: {
    code: string
    from: number | null
    to: number | null
  }
}

export interface AppData {
  settings: Settings
  inventory: Record<string, InventoryItem>
  logs: LogEntry[]
}

export interface CommandResult {
  ok: boolean
  message?: string
  logId?: string
}

export type StockFilter = 'all' | 'in-stock' | 'out-of-stock' | 'low-stock'



