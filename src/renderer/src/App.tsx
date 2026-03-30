import { useEffect, useMemo, useState } from 'react'
import type { JSX } from 'react'
import type {
  AppData,
  BackupFrequency,
  InventoryItem,
  LogEntry,
  StockFilter
} from '../../shared/inventory'
import { AppShell } from './components/AppShell'
import { ColorGrid } from './components/ColorGrid'
import { ConfirmDialog } from './components/ConfirmDialog'
import { HistoryModal } from './components/HistoryModal'
import { ItemModal } from './components/ItemModal'
import { RecipeDrawer } from './components/RecipeDrawer'
import { SettingsModal } from './components/SettingsModal'
import { ToastUndo } from './components/ToastUndo'
import { buildVisibleCards } from './lib/inventory'
import type { LetterFilter, SortDirection, SortMode } from './lib/inventory'

interface ToastState {
  text: string
  undoableLogId?: string
}

interface RecipeEntry {
  mode: 'add' | 'subtract'
  amountText: string
}

interface ConfirmState {
  title: string
  message: string
  resolve: (confirmed: boolean) => void
}

type HistoryLimitMode = '50' | '100' | '500' | '1000' | 'custom' | 'unlimited'

function toHistoryLimitMode(limit: number | null): HistoryLimitMode {
  if (limit === null) {
    return 'unlimited'
  }

  if (limit === 50 || limit === 100 || limit === 500 || limit === 1000) {
    return String(limit) as '50' | '100' | '500' | '1000'
  }

  return 'custom'
}

function parsePositiveInteger(text: string): number | null {
  if (!/^\d+$/.test(text.trim())) {
    return null
  }

  const value = Number(text)
  if (!Number.isInteger(value) || value <= 0) {
    return null
  }

  return value
}

function App(): JSX.Element {
  const [data, setData] = useState<AppData | null>(null)
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [query, setQuery] = useState<string>('')
  const [filter, setFilter] = useState<StockFilter>('all')
  const [selectedLetters, setSelectedLetters] = useState<LetterFilter[]>([])
  const [sortMode, setSortMode] = useState<SortMode>('code')
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc')
  const [selectedCode, setSelectedCode] = useState<string | null>(null)
  const [recipeOpen, setRecipeOpen] = useState<boolean>(false)
  const [recipe, setRecipe] = useState<Record<string, RecipeEntry>>({})
  const [showHistory, setShowHistory] = useState<boolean>(false)
  const [showSettings, setShowSettings] = useState<boolean>(false)
  const [toast, setToast] = useState<ToastState | null>(null)
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null)
  const [historyLimitMode, setHistoryLimitMode] = useState<HistoryLimitMode>('500')
  const [customHistoryLimitText, setCustomHistoryLimitText] = useState<string>('')
  const [backupEnabled, setBackupEnabled] = useState<boolean>(false)
  const [backupDirectory, setBackupDirectory] = useState<string>('')
  const [backupFrequency, setBackupFrequency] = useState<BackupFrequency>('daily')

  async function refreshData(): Promise<void> {
    const nextData: AppData = await window.api.getState()
    const nextLogs: LogEntry[] = await window.api.getRecentLogs(nextData.settings.historyLimit)
    setData(nextData)
    setLogs(nextLogs)
  }

  useEffect(() => {
    void refreshData()
  }, [])

  useEffect(() => {
    if (!toast) {
      return
    }

    const timer = setTimeout(() => setToast(null), 5000)
    return () => clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    if (!data) {
      return
    }

    setHistoryLimitMode(toHistoryLimitMode(data.settings.historyLimit))
    setCustomHistoryLimitText(data.settings.historyLimit === null ? '' : `${data.settings.historyLimit}`)
    setBackupEnabled(data.settings.backup.enabled)
    setBackupDirectory(data.settings.backup.directory)
    setBackupFrequency(data.settings.backup.frequency)
  }, [data])

  const cards = useMemo(() => {
    if (!data) {
      return []
    }

    return buildVisibleCards(data, query, filter, selectedLetters, sortMode, sortDirection)
  }, [data, query, filter, selectedLetters, sortMode, sortDirection])

  async function runCommand(
    action: () => Promise<{ ok: boolean; message?: string; logId?: string }>,
    successText: string
  ): Promise<void> {
    const result = await action()
    if (!result.ok) {
      setToast({ text: result.message ?? '这次没有成功，再试试吧。' })
      return
    }

    await refreshData()
    setToast({ text: successText, undoableLogId: result.logId })
  }

  function openConfirm(title: string, message: string): Promise<boolean> {
    return new Promise((resolve) => {
      setConfirmState({ title, message, resolve })
    })
  }

  async function confirmTwice(firstText: string, secondText: string): Promise<boolean> {
    const firstConfirmed = await openConfirm('请先确认', firstText)
    if (!firstConfirmed) {
      return false
    }

    return openConfirm('再确认一次', secondText)
  }

  async function saveHistoryLimit(): Promise<void> {
    let nextLimit: number | null

    if (historyLimitMode === 'unlimited') {
      nextLimit = null
    } else if (historyLimitMode === 'custom') {
      const parsed = parsePositiveInteger(customHistoryLimitText)
      if (parsed === null) {
        setToast({ text: '请先填写一个正整数的历史记录条数。' })
        return
      }
      nextLimit = parsed
    } else {
      nextLimit = Number(historyLimitMode)
    }

    await runCommand(() => window.api.setHistoryLimit({ historyLimit: nextLimit }), '历史记录条数设置已保存。')
  }

  async function saveBackupSettings(): Promise<void> {
    if (!backupDirectory.trim()) {
      setToast({ text: '请先选择备份目录。' })
      return
    }

    await runCommand(
      () =>
        window.api.setBackupSettings({
          enabled: backupEnabled,
          directory: backupDirectory,
          frequency: backupFrequency
        }),
      '备份设置已保存。'
    )
  }

  if (!data) {
    return <div className="loading">豆豆仓库正在准备中...</div>
  }

  return (
    <>
      <AppShell
        query={query}
        onQueryChange={setQuery}
        filter={filter}
        onFilterChange={setFilter}
        selectedLetters={selectedLetters}
        onToggleLetter={(letter) => {
          setSelectedLetters((prev) =>
            prev.includes(letter) ? prev.filter((item) => item !== letter) : [...prev, letter]
          )
        }}
        onResetLetterFilter={() => setSelectedLetters([])}
        sortMode={sortMode}
        onSortModeChange={setSortMode}
        sortDirection={sortDirection}
        onSortDirectionChange={setSortDirection}
        globalThreshold={data.settings.globalThreshold}
        onGlobalThresholdChange={(nextValue) => {
          void runCommand(() => window.api.setGlobalThreshold(nextValue), '全局预警线记下来啦。')
        }}
        onOpenHistory={() => setShowHistory(true)}
        onOpenSettings={() => setShowSettings(true)}
        onToggleRecipe={() => setRecipeOpen((prev) => !prev)}
        recipeOpen={recipeOpen}
      >
        <ColorGrid
          cards={cards}
          recipeModeEnabled={recipeOpen}
          onSelectCard={setSelectedCode}
          onAddToRecipe={(code) => {
            setRecipe((prev) => ({
              ...prev,
              [code]: prev[code] ?? { mode: 'subtract', amountText: '1' }
            }))
            setRecipeOpen(true)
          }}
        />
      </AppShell>

      <RecipeDrawer
        open={recipeOpen}
        recipe={recipe}
        inventory={data.inventory}
        onClose={() => setRecipeOpen(false)}
        onRemove={(code) => {
          setRecipe((prev) => {
            const next = { ...prev }
            delete next[code]
            return next
          })
        }}
        onSetMode={(code, mode) => {
          const currentAmount = parsePositiveInteger(recipe[code]?.amountText ?? '')
          const stock = data.inventory[code]?.count ?? 0
          if (mode === 'subtract' && currentAmount !== null && currentAmount > stock) {
            setToast({ text: `${code} 库存不足，当前仅剩 ${stock}。` })
          }

          setRecipe((prev) => ({
            ...prev,
            [code]: {
              ...prev[code],
              mode
            }
          }))
        }}
        onSetAmountText={(code, amountText) => {
          const sanitized = amountText.replace(/\D/g, '')
          if (sanitized !== amountText) {
            setToast({ text: '只能输入正整数字符。' })
          }

          const normalized = sanitized.trim()

          if (normalized !== '') {
            const parsed = parsePositiveInteger(normalized)
            if (parsed === null) {
              setToast({ text: '请输入大于 0 的整数数量。' })
              return
            }

            if ((recipe[code]?.mode ?? 'subtract') === 'subtract') {
              const stock = data.inventory[code]?.count ?? 0
              if (parsed > stock) {
                setToast({ text: `${code} 库存不足，当前仅剩 ${stock}。` })
              }
            }
          }

          setRecipe((prev) => ({
            ...prev,
            [code]: {
              ...prev[code],
              amountText
            }
          }))
        }}
        onClearAll={() => {
          void (async () => {
            const confirmed = await confirmTwice(
              '一键移除会清空当前调色盘里的所有条目。要继续吗？',
              '请再次确认：真的要一键移除全部条目吗？'
            )
            if (!confirmed) {
              return
            }

            setRecipe({})
            setToast({ text: '调色盘已经清空啦。' })
          })()
        }}
        onConsume={() => {
          const entries = Object.entries(recipe)
          if (entries.length === 0) {
            setToast({ text: '调色盘还是空的哦。' })
            return
          }

          const invalidCodes: string[] = []
          const insufficientCodes: string[] = []
          const deltas: Record<string, number> = {}

          for (const [code, entry] of entries) {
            const amount = Number(entry.amountText.trim())
            if (!Number.isInteger(amount) || amount <= 0) {
              invalidCodes.push(code)
              continue
            }

            const delta = entry.mode === 'add' ? amount : -amount
            const item = data.inventory[code] as InventoryItem | undefined
            if (!item) {
              invalidCodes.push(code)
              continue
            }

            if (delta < 0 && item.count + delta < 0) {
              insufficientCodes.push(code)
              continue
            }

            deltas[code] = delta
          }

          if (invalidCodes.length > 0) {
            setToast({ text: `这些色号数量不合法：${invalidCodes.join('、')}（需大于 0 的整数）` })
            return
          }

          if (insufficientCodes.length > 0) {
            setRecipe((prev) => {
              const next = { ...prev }
              for (const code of insufficientCodes) {
                delete next[code]
              }
              return next
            })
            setToast({ text: `豆豆不足啦：${insufficientCodes.join('、')}，已从调色盘移除。` })
            return
          }

          if (Object.keys(deltas).length === 0) {
            setToast({ text: '还没有可提交的调色盘条目。' })
            return
          }

          void (async () => {
            const confirmed = await confirmTwice(
              '确认执行一键消耗/补货吗？提交后会立即改动库存。',
              '请再次确认：这次调色盘提交要正式生效啦？'
            )
            if (!confirmed) {
              return
            }

            const result = await window.api.batchAdjust({ items: deltas })
            if (!result.ok) {
              setToast({ text: result.message ?? '这次没有成功，再试试吧。' })
              return
            }

            await refreshData()
            setRecipe({})
            setToast({ text: '调色盘已提交并更新库存。', undoableLogId: result.logId })
          })()
        }}
      />

      {selectedCode ? (
        <ItemModal
          data={data}
          code={selectedCode}
          onClose={() => setSelectedCode(null)}
          onAdjust={async (delta) => {
            if (!selectedCode || delta === 0) {
              return false
            }

            const result = await window.api.adjustSingle({ code: selectedCode, delta })
            if (!result.ok) {
              setToast({ text: result.message ?? '这次没有成功，再试试吧。' })
              return false
            }

            await refreshData()
            setToast({ text: '库存已更新，记下来啦。', undoableLogId: result.logId })
            return true
          }}
          onSetThreshold={(threshold) => {
            if (!selectedCode) {
              return
            }

            void runCommand(
              () => window.api.setCustomThreshold({ code: selectedCode, threshold }),
              '专属预警线已更新。'
            )
          }}
          onAddToRecipe={(code) => {
            setRecipe((prev) => ({
              ...prev,
              [code]: prev[code] ?? { mode: 'subtract', amountText: '1' }
            }))
            setRecipeOpen(true)
          }}
        />
      ) : null}

      {showHistory ? (
        <HistoryModal
          logs={logs}
          historyLimit={data.settings.historyLimit}
          historyLimitMode={historyLimitMode}
          customHistoryLimitText={customHistoryLimitText}
          onHistoryLimitModeChange={setHistoryLimitMode}
          onCustomHistoryLimitTextChange={setCustomHistoryLimitText}
          onSaveHistoryLimit={() => {
            void saveHistoryLimit()
          }}
          onClose={() => setShowHistory(false)}
          onClear={() => {
            void (async () => {
              const confirmed = await confirmTwice(
                '清空历史记录会删除当前所有操作记录，且无法恢复。要继续吗？',
                '请再次确认：真的要清空历史记录吗？'
              )
              if (!confirmed) {
                return
              }

              await runCommand(() => window.api.clearLogs(), '历史记录已清空。')
            })()
          }}
          onUndo={(logId) => {
            void runCommand(() => window.api.undoLog({ logId }), '已撤回这次手滑操作。')
          }}
        />
      ) : null}

      {showSettings ? (
        <SettingsModal
          onClose={() => setShowSettings(false)}
          onResetAll={() => {
            void (async () => {
              const confirmed = await confirmTwice(
                '重置库存会把所有色号直接改为 1000，当前库存记录会丢失。要继续吗？',
                '请再次确认：真的要执行“重置库存”吗？'
              )
              if (!confirmed) {
                return
              }

              await runCommand(() => window.api.resetAll(), '全部库存都重置为 1000 啦。')
            })()
          }}
          onResetWarning={() => {
            void (async () => {
              const confirmed = await confirmTwice(
                '重置预警线会把全局和所有色号预警线统一重置到 500。要继续吗？',
                '请再次确认：真的要执行“重置预警线”吗？'
              )
              if (!confirmed) {
                return
              }

              await runCommand(() => window.api.resetWarning(), '预警线已全部重置到 500。')
            })()
          }}
          historyLimitMode={historyLimitMode}
          customHistoryLimitText={customHistoryLimitText}
          onHistoryLimitModeChange={setHistoryLimitMode}
          onCustomHistoryLimitTextChange={setCustomHistoryLimitText}
          onSaveHistoryLimit={() => {
            void saveHistoryLimit()
          }}
          onExportData={() => {
            void (async () => {
              const result = await window.api.exportData()
              if (!result.ok) {
                setToast({ text: result.message ?? '导出失败，请稍后再试。' })
                return
              }

              setToast({ text: `导出成功：${result.path ?? '已生成 JSON 文件'}` })
            })()
          }}
          onImportData={() => {
            void (async () => {
              const confirmed = await confirmTwice(
                '导入会覆盖当前全部数据（库存、预警线、设置、历史记录、备份配置）。要继续吗？',
                '请再次确认：确定要导入并覆盖当前软件状态吗？'
              )
              if (!confirmed) {
                return
              }

              const result = await window.api.importData()
              if (!result.ok) {
                setToast({ text: result.message ?? '导入失败，请检查 JSON 文件。' })
                return
              }

              await refreshData()
              setToast({ text: '导入完成，软件状态已按文件完全恢复。' })
            })()
          }}
          backupEnabled={backupEnabled}
          backupDirectory={backupDirectory}
          backupFrequency={backupFrequency}
          backupLastAt={data.settings.backup.lastBackupAt}
          backupNextAt={data.settings.backup.nextBackupAt}
          onToggleBackupEnabled={setBackupEnabled}
          onPickBackupDirectory={() => {
            void (async () => {
              const result = await window.api.pickBackupDirectory()
              if (!result.ok || !result.path) {
                if (result.message) {
                  setToast({ text: result.message })
                }
                return
              }

              setBackupDirectory(result.path)
            })()
          }}
          onBackupFrequencyChange={setBackupFrequency}
          onSaveBackupSettings={() => {
            void saveBackupSettings()
          }}
          onBackupNow={() => {
            void (async () => {
              const result = await window.api.backupNow()
              if (!result.ok) {
                setToast({ text: result.message ?? '手动备份失败。' })
                return
              }

              await refreshData()
              setToast({ text: `备份完成：${result.path ?? '已生成备份文件'}` })
            })()
          }}
        />
      ) : null}

      {toast ? (
        <ToastUndo
          text={toast.text}
          undoableLogId={toast.undoableLogId}
          onUndo={(logId) => {
            void runCommand(() => window.api.undoLog({ logId }), '已撤回最近这一步。')
            setToast(null)
          }}
          onClose={() => setToast(null)}
        />
      ) : null}

      {confirmState ? (
        <ConfirmDialog
          title={confirmState.title}
          message={confirmState.message}
          onConfirm={() => {
            confirmState.resolve(true)
            setConfirmState(null)
          }}
          onCancel={() => {
            confirmState.resolve(false)
            setConfirmState(null)
          }}
        />
      ) : null}
    </>
  )
}

export default App
