import { useMemo, useState } from 'react'
import type { JSX } from 'react'
import type { AppData } from '../../../shared/inventory'
import { getCardColor, getItemThreshold } from '../lib/inventory'

interface ItemModalProps {
  data: AppData
  code: string
  onClose: () => void
  onAdjust: (delta: number) => Promise<boolean>
  onSetThreshold: (threshold: number | null) => void
  onAddToRecipe: (code: string) => void
}

export function ItemModal(props: ItemModalProps): JSX.Element {
  const item = props.data.inventory[props.code]
  const [adjustMode, setAdjustMode] = useState<'add' | 'subtract'>('add')
  const [adjustAmountText, setAdjustAmountText] = useState<string>('')
  const [adjustFeedback, setAdjustFeedback] = useState<string>('')
  const [thresholdFeedback, setThresholdFeedback] = useState<string>('')
  const [customThresholdText, setCustomThresholdText] = useState<string>(
    item.customThreshold === null ? '' : String(item.customThreshold)
  )

  const activeThreshold = useMemo(() => getItemThreshold(props.data, item), [props.data, item])

  async function submitAdjust(): Promise<void> {
    const amount = Math.floor(Number(adjustAmountText.trim()))
    if (!Number.isFinite(amount) || amount <= 0) {
      setAdjustFeedback('请输入大于 0 的调整数量哦。')
      return
    }

    const delta = adjustMode === 'add' ? amount : -amount
    const ok = await props.onAdjust(delta)
    if (!ok) {
      return
    }

    setAdjustFeedback(
      adjustMode === 'add'
        ? `已提交增加 ${amount} 颗，马上帮你记下来啦。`
        : `已提交减少 ${amount} 颗，马上帮你记下来啦。`
    )
    setAdjustAmountText('')
  }

  return (
    <div className="modal-backdrop" onClick={props.onClose}>
      <div className="item-modal" onClick={(event) => event.stopPropagation()}>
        <button type="button" className="close-btn" onClick={props.onClose}>
          ×
        </button>

        <div className="modal-head">
          <div className="modal-bead" style={{ backgroundColor: getCardColor(item) }}></div>
          <div>
            <h2>{props.code}</h2>
            <p>当前库存：{item.count} 颗</p>
            <p>预警线：{activeThreshold}</p>
          </div>
        </div>

        <div className="manual-input-row">
          <div className="adjust-mode-row">
            <label>
              <input
                type="radio"
                name="adjust-mode"
                checked={adjustMode === 'add'}
                onChange={() => setAdjustMode('add')}
              />
              加号（入库）
            </label>
            <label>
              <input
                type="radio"
                name="adjust-mode"
                checked={adjustMode === 'subtract'}
                onChange={() => setAdjustMode('subtract')}
              />
              减号（出库）
            </label>
          </div>

          <input
            type="text"
            inputMode="numeric"
            placeholder="输入本次调整数量"
            value={adjustAmountText}
            onChange={(event) => setAdjustAmountText(event.target.value.replace(/\D/g, ''))}
          />
          <button type="button" onClick={() => void submitAdjust()}>
            确认调整
          </button>
          <button type="button" onClick={() => props.onAddToRecipe(props.code)}>
            加入调色盘
          </button>
          {adjustFeedback ? <p className="feedback-text">{adjustFeedback}</p> : null}
        </div>

        <div className="threshold-row">
          <label>
            专属预警线
            <input
              type="number"
              min={0}
              placeholder="留空=使用全局"
              value={customThresholdText}
              onChange={(event) => setCustomThresholdText(event.target.value)}
            />
          </label>
          <button
            type="button"
            onClick={() => {
              const text = customThresholdText.trim()
              if (!text) {
                props.onSetThreshold(null)
                setThresholdFeedback('已恢复使用全局预警线。')
                return
              }

              const threshold = Number(text)
              if (!Number.isInteger(threshold) || threshold < 0) {
                setThresholdFeedback('请输入大于等于 0 的整数预警线。')
                return
              }

              props.onSetThreshold(threshold)
              setThresholdFeedback('专属预警线已提交，马上生效。')
            }}
          >
            保存预警线
          </button>
          {thresholdFeedback ? <p className="feedback-text">{thresholdFeedback}</p> : null}
        </div>
      </div>
    </div>
  )
}






