import type { JSX } from 'react'
import { X } from 'lucide-react'
import type { LogEntry } from '../../../shared/inventory'

const undoableTypes = new Set<LogEntry['type']>([
  'single_adjust',
  'batch_consume',
  'batch_adjust',
  'threshold_update',
  'reset_all',
  'reset_warning'
])

const typeLabelMap: Record<LogEntry['type'], string> = {
  single_adjust: '单色调整',
  batch_consume: '调色盘消耗',
  batch_adjust: '调色盘提交',
  threshold_update: '预警线调整',
  reset_all: '重置库存',
  reset_warning: '重置预警线',
  undo: '撤销操作'
}

interface HistoryModalProps {
  logs: LogEntry[]
  historyLimit: number | null
  historyLimitMode: '50' | '100' | '500' | '1000' | 'custom' | 'unlimited'
  customHistoryLimitText: string
  onHistoryLimitModeChange: (mode: '50' | '100' | '500' | '1000' | 'custom' | 'unlimited') => void
  onCustomHistoryLimitTextChange: (text: string) => void
  onSaveHistoryLimit: () => void
  onClose: () => void
  onClear: () => void
  onUndo: (logId: string) => void
}

function thresholdText(value: number | null): string {
  return value === null ? '跟随全局' : `${value}`
}

function detailText(log: LogEntry): string {
  if (log.type === 'reset_all') {
    return '将所有库存统一重置为 1000。'
  }

  if (log.type === 'reset_warning') {
    return '将全局与所有色号预警线统一重置为默认值。'
  }

  if (log.type === 'threshold_update' && log.thresholdChange) {
    if (log.thresholdChange.code === '__GLOBAL__') {
      return `全局预警线 ${thresholdText(log.thresholdChange.from)} -> ${thresholdText(log.thresholdChange.to)}`
    }

    return `${log.thresholdChange.code} ${thresholdText(log.thresholdChange.from)} -> ${thresholdText(log.thresholdChange.to)}`
  }

  const text = Object.entries(log.details)
    .map(([code, delta]) => `${code} ${delta > 0 ? '+' : ''}${delta}`)
    .join('，')

  return text || '无明细'
}

export function HistoryModal(props: HistoryModalProps): JSX.Element {
  return (
    <div className="modal-backdrop" onClick={props.onClose}>
      <div className="history-modal" onClick={(event) => event.stopPropagation()}>
        <div className="history-head">
          <h2>历史记录（当前存储上限：{props.historyLimit === null ? '无限' : props.historyLimit}）</h2>
          <div className="history-head-actions">
            <button type="button" className="history-clear-btn" onClick={props.onClear}>
              清空记录
            </button>
            <button type="button" className="modal-close-icon" onClick={props.onClose} aria-label="关闭历史记录">
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="history-limit-row">
          <label>
            存储条数
            <select
              value={props.historyLimitMode}
              onChange={(event) =>
                props.onHistoryLimitModeChange(
                  event.target.value as '50' | '100' | '500' | '1000' | 'custom' | 'unlimited'
                )
              }
            >
              <option value="50">50</option>
              <option value="100">100</option>
              <option value="500">500</option>
              <option value="1000">1000</option>
              <option value="unlimited">无限</option>
              <option value="custom">自定义</option>
            </select>
          </label>

          {props.historyLimitMode === 'custom' ? (
            <label>
              自定义条数
              <input
                type="text"
                inputMode="numeric"
                value={props.customHistoryLimitText}
                onChange={(event) => props.onCustomHistoryLimitTextChange(event.target.value.replace(/\D/g, ''))}
                placeholder="请输入正整数"
              />
            </label>
          ) : null}

          <button type="button" className="primary-btn" onClick={props.onSaveHistoryLimit}>
            保存条数设置
          </button>
        </div>

        <div className="history-list">
          {props.logs.length === 0 ? <p>还没有记录，先动动你的豆豆库存吧～</p> : null}
          {props.logs.map((log) => (
            <div key={log.id} className="history-item">
              <div>
                <p>{typeLabelMap[log.type]}</p>
                <p>{detailText(log)}</p>
                <small>{new Date(log.timestamp).toLocaleString()}</small>
              </div>

              {undoableTypes.has(log.type) ? (
                <button type="button" disabled={Boolean(log.undone)} onClick={() => props.onUndo(log.id)}>
                  {log.undone ? '已撤回' : '撤回'}
                </button>
              ) : null}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}








