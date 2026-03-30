import type { JSX } from 'react'
import { X } from 'lucide-react'
import type { BackupFrequency } from '../../../shared/inventory'

interface SettingsModalProps {
  onClose: () => void
  onResetAll: () => void
  onResetWarning: () => void
  historyLimitMode: '50' | '100' | '500' | '1000' | 'custom' | 'unlimited'
  customHistoryLimitText: string
  onHistoryLimitModeChange: (mode: '50' | '100' | '500' | '1000' | 'custom' | 'unlimited') => void
  onCustomHistoryLimitTextChange: (text: string) => void
  onSaveHistoryLimit: () => void
  onExportData: () => void
  onImportData: () => void
  backupEnabled: boolean
  backupDirectory: string
  backupFrequency: BackupFrequency
  backupLastAt: string | null
  backupNextAt: string | null
  onToggleBackupEnabled: (enabled: boolean) => void
  onPickBackupDirectory: () => void
  onBackupFrequencyChange: (frequency: BackupFrequency) => void
  onSaveBackupSettings: () => void
  onBackupNow: () => void
}

export function SettingsModal(props: SettingsModalProps): JSX.Element {
  return (
    <div className="modal-backdrop" onClick={props.onClose}>
      <div className="settings-modal" onClick={(event) => event.stopPropagation()}>
        <div className="settings-head">
          <h2>设置中心</h2>
          <button type="button" className="modal-close-icon" onClick={props.onClose} aria-label="关闭设置">
            <X size={16} />
          </button>
        </div>

        <section className="settings-section">
          <h3>库存与预警</h3>
          <div className="settings-actions-row">
            <button type="button" className="secondary-btn" onClick={props.onResetAll}>
              重置库存
            </button>
            <button type="button" className="secondary-btn" onClick={props.onResetWarning}>
              重置预警线
            </button>
          </div>
        </section>

        <section className="settings-section">
          <h3>历史记录条数</h3>
          <div className="settings-actions-row">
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

            {props.historyLimitMode === 'custom' ? (
              <input
                type="text"
                inputMode="numeric"
                value={props.customHistoryLimitText}
                onChange={(event) => props.onCustomHistoryLimitTextChange(event.target.value.replace(/\D/g, ''))}
                placeholder="正整数"
              />
            ) : null}

            <button type="button" className="primary-btn" onClick={props.onSaveHistoryLimit}>
              保存
            </button>
          </div>
        </section>

        <section className="settings-section">
          <h3>数据导入导出</h3>
          <div className="settings-actions-row">
            <button type="button" className="secondary-btn" onClick={props.onExportData}>
              导出全部数据
            </button>
            <button type="button" className="warn-btn" onClick={props.onImportData}>
              导入并覆盖
            </button>
          </div>
        </section>

        <section className="settings-section">
          <h3>定期备份</h3>
          <div className="settings-actions-row settings-actions-row-compact backup-row">
            <label className="backup-toggle-label">
              <input
                type="checkbox"
                checked={props.backupEnabled}
                onChange={(event) => props.onToggleBackupEnabled(event.target.checked)}
              />
              启用自动备份
            </label>
          </div>

          <div className="settings-actions-row backup-row">
            <input type="text" value={props.backupDirectory} readOnly />
            <button type="button" className="secondary-btn" onClick={props.onPickBackupDirectory}>
              选择目录
            </button>
          </div>

          <div className="settings-actions-row backup-row">
            <select
              value={props.backupFrequency}
              onChange={(event) => props.onBackupFrequencyChange(event.target.value as BackupFrequency)}
            >
              <option value="daily">每天</option>
              <option value="weekly">每周</option>
              <option value="monthly">每月</option>
            </select>
            <button type="button" className="primary-btn" onClick={props.onSaveBackupSettings}>
              保存备份设置
            </button>
            <button type="button" className="secondary-btn" onClick={props.onBackupNow}>
              手动备份
            </button>
          </div>

          <p className="settings-note">
            上次备份：{props.backupLastAt ? new Date(props.backupLastAt).toLocaleString() : '尚未备份'}
          </p>
          <p className="settings-note">
            下次自动备份：{props.backupNextAt ? new Date(props.backupNextAt).toLocaleString() : '未设置'}
          </p>
        </section>
      </div>
    </div>
  )
}



