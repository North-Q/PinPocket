import { promises as fs } from 'node:fs'
import { dirname, join } from 'node:path'
import { app } from 'electron'
import beadsColors from '../../beads_colors.json'
import type {
  AppData,
  BackupFrequency,
  BackupSettings,
  InventoryItem,
  LogEntry,
  Settings
} from '../shared/inventory'

const DATA_FILE_NAME = 'data.json'
const PERSIST_DEBOUNCE_MS = 250
const DEFAULT_HISTORY_LIMIT = 500

let writeTimer: ReturnType<typeof setTimeout> | null = null

const colorTemplate = beadsColors as Record<string, { rgb: number[] }>

function normalizeInteger(value: unknown, fallback: number, min = 0): number {
  if (!Number.isFinite(value)) {
	return fallback
  }

  return Math.max(min, Math.trunc(Number(value)))
}

function normalizeHistoryLimit(value: unknown): number | null {
  if (value === null || value === -1 || value === 'unlimited') {
	return null
  }

  if (!Number.isFinite(value)) {
	return DEFAULT_HISTORY_LIMIT
  }

  const limit = Math.trunc(Number(value))
  return limit > 0 ? limit : DEFAULT_HISTORY_LIMIT
}

function parseBackupFrequency(value: unknown): BackupFrequency {
  return value === 'weekly' || value === 'monthly' ? value : 'daily'
}

function getDefaultBackupDirectory(): string {
  return dirname(app.getPath('exe'))
}

function normalizeBackupSettings(raw: unknown): BackupSettings {
  const rawSettings = (raw ?? {}) as Partial<BackupSettings>

  return {
	enabled: Boolean(rawSettings.enabled),
	directory:
	  typeof rawSettings.directory === 'string' && rawSettings.directory.trim() !== ''
		? rawSettings.directory
		: getDefaultBackupDirectory(),
	frequency: parseBackupFrequency(rawSettings.frequency),
	lastBackupAt:
	  typeof rawSettings.lastBackupAt === 'string' && rawSettings.lastBackupAt.trim() !== ''
		? rawSettings.lastBackupAt
		: null,
	nextBackupAt:
	  typeof rawSettings.nextBackupAt === 'string' && rawSettings.nextBackupAt.trim() !== ''
		? rawSettings.nextBackupAt
		: null
  }
}

function toRgbTuple(code: string, rgb: number[]): InventoryItem['rgb'] {
  if (rgb.length !== 3 || rgb.some((channel) => !Number.isInteger(channel))) {
	throw new Error(`Invalid RGB data for color ${code}`)
  }

  return [rgb[0], rgb[1], rgb[2]]
}

function normalizeInventory(rawInventory: unknown): Record<string, InventoryItem> {
  const source = (rawInventory ?? {}) as Record<string, Partial<InventoryItem>>

  return Object.fromEntries(
	Object.entries(colorTemplate).map(([code, template]) => {
	  const candidate = source[code]
	  const rgbSource = Array.isArray(candidate?.rgb) ? candidate.rgb : template.rgb

	  const item: InventoryItem = {
		rgb: toRgbTuple(code, rgbSource as number[]),
		count: normalizeInteger(candidate?.count, 1000, 0),
		customThreshold:
		  candidate?.customThreshold === null || candidate?.customThreshold === undefined
			? null
			: normalizeInteger(candidate.customThreshold, 0, 0)
	  }

	  return [code, item]
	})
  )
}

function normalizeLogs(rawLogs: unknown): LogEntry[] {
  if (!Array.isArray(rawLogs)) {
	return []
  }

  return rawLogs
	.map((entry, index) => {
	  const candidate = (entry ?? {}) as Partial<LogEntry>
	  const detailsSource = candidate.details ?? {}
	  const details: Record<string, number> = {}

	  for (const [code, delta] of Object.entries(detailsSource)) {
		if (Number.isFinite(delta)) {
		  details[code.toUpperCase()] = Math.trunc(delta)
		}
	  }

	  const thresholdSource = candidate.thresholdChange
	  const thresholdChange = thresholdSource
		? {
			code: String(thresholdSource.code ?? '').toUpperCase(),
			from:
			  thresholdSource.from === null || thresholdSource.from === undefined
				? null
				: normalizeInteger(thresholdSource.from, 0, 0),
			to:
			  thresholdSource.to === null || thresholdSource.to === undefined
				? null
				: normalizeInteger(thresholdSource.to, 0, 0)
		  }
		: undefined

	  const type: LogEntry['type'] =
		candidate.type === 'single_adjust' ||
		candidate.type === 'batch_consume' ||
		candidate.type === 'batch_adjust' ||
		candidate.type === 'threshold_update' ||
		candidate.type === 'reset_all' ||
		candidate.type === 'reset_warning' ||
		candidate.type === 'undo'
		  ? candidate.type
		  : 'undo'

	  return {
		id:
		  typeof candidate.id === 'string' && candidate.id.trim() !== ''
			? candidate.id
			: `legacy-${index}-${Date.now()}`,
		type,
		details,
		timestamp:
		  typeof candidate.timestamp === 'string' && candidate.timestamp.trim() !== ''
			? candidate.timestamp
			: new Date().toISOString(),
		undone: Boolean(candidate.undone),
		thresholdChange
	  }
	})
	.slice(0, 50000)
}

function normalizeData(rawData: unknown): AppData {
  const source = (rawData ?? {}) as Partial<AppData>
  const sourceSettings = (source.settings ?? {}) as Partial<Settings>

  const normalized: AppData = {
	settings: {
	  globalThreshold: normalizeInteger(sourceSettings.globalThreshold, 1000, 0),
	  theme: 'pink-dream',
	  historyLimit: normalizeHistoryLimit(sourceSettings.historyLimit),
	  backup: normalizeBackupSettings(sourceSettings.backup)
	},
	inventory: normalizeInventory(source.inventory),
	logs: normalizeLogs(source.logs)
  }

  if (normalized.settings.historyLimit !== null) {
	normalized.logs = normalized.logs.slice(0, normalized.settings.historyLimit)
  }

  return normalized
}

function createInitialData(): AppData {
  return normalizeData({
	settings: {
	  globalThreshold: 1000,
	  theme: 'pink-dream',
	  historyLimit: DEFAULT_HISTORY_LIMIT,
	  backup: normalizeBackupSettings(undefined)
	},
	inventory: Object.fromEntries(
	  Object.entries(colorTemplate).map(([code, value]) => [
		code,
		{
		  rgb: toRgbTuple(code, value.rgb),
		  count: 1000,
		  customThreshold: null
		}
	  ])
	),
	logs: []
  })
}

export class StorageService {
  private data: AppData | null = null

  private get dataPath(): string {
	return join(app.getPath('userData'), DATA_FILE_NAME)
  }

  async bootstrap(): Promise<AppData> {
	if (this.data) {
	  return this.data
	}

	try {
	  const fileContent = await fs.readFile(this.dataPath, 'utf-8')
	  this.data = normalizeData(JSON.parse(fileContent) as unknown)
	  return this.data
	} catch {
	  this.data = createInitialData()
	  await this.persistImmediate(this.data)
	  return this.data
	}
  }

  getSnapshot(): AppData {
	if (!this.data) {
	  throw new Error('StorageService has not been initialized.')
	}

	return JSON.parse(JSON.stringify(this.data)) as AppData
  }

  applyMutation(mutator: (draft: AppData) => void): void {
	if (!this.data) {
	  throw new Error('StorageService has not been initialized.')
	}

	mutator(this.data)
	this.persistDebounced(this.data)
  }

  async replaceAll(rawData: unknown): Promise<void> {
	if (!this.data) {
	  throw new Error('StorageService has not been initialized.')
	}

	this.data = normalizeData(rawData)
	await this.persistImmediate(this.data)
  }

  appendLog(entry: Omit<LogEntry, 'id' | 'timestamp'>): string {
	const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
	const fullEntry: LogEntry = {
	  ...entry,
	  id,
	  timestamp: new Date().toISOString()
	}

	this.applyMutation((draft) => {
	  draft.logs.unshift(fullEntry)
	  if (draft.settings.historyLimit !== null) {
		draft.logs = draft.logs.slice(0, draft.settings.historyLimit)
	  }
	})

	return id
  }

  getDefaultBackupDirectory(): string {
	return getDefaultBackupDirectory()
  }

  async exportToFile(filePath: string): Promise<void> {
	const snapshot = this.getSnapshot()
	await fs.writeFile(filePath, JSON.stringify(snapshot, null, 2), 'utf-8')
  }

  async writeBackupFile(directory: string): Promise<string> {
	const snapshot = this.getSnapshot()
	const targetDir = directory.trim() || getDefaultBackupDirectory()
	await fs.mkdir(targetDir, { recursive: true })
	const stamp = new Date().toISOString().replace(/[:.]/g, '-').replace('T', '_').replace('Z', '')
	const filePath = join(targetDir, `pinpocket-backup-${stamp}.json`)
	await fs.writeFile(filePath, JSON.stringify(snapshot, null, 2), 'utf-8')
	return filePath
  }


  private async persistImmediate(data: AppData): Promise<void> {
	await fs.mkdir(app.getPath('userData'), { recursive: true })
	await fs.writeFile(this.dataPath, JSON.stringify(data, null, 2), 'utf-8')
  }

  private persistDebounced(data: AppData): void {
	if (writeTimer) {
	  clearTimeout(writeTimer)
	}

	writeTimer = setTimeout(() => {
	  void this.persistImmediate(data)
	}, PERSIST_DEBOUNCE_MS)
  }
}

export const storageService = new StorageService()





