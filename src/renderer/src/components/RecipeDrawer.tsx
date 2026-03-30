import type { JSX } from 'react'
import { getCardColor } from '../lib/inventory'
import type { InventoryItem } from '../../../shared/inventory'

interface RecipeEntry {
  mode: 'add' | 'subtract'
  amountText: string
}

interface RecipeDrawerProps {
  open: boolean
  recipe: Record<string, RecipeEntry>
  inventory: Record<string, InventoryItem>
  onClose: () => void
  onRemove: (code: string) => void
  onSetMode: (code: string, mode: 'add' | 'subtract') => void
  onSetAmountText: (code: string, amountText: string) => void
  onClearAll: () => void
  onConsume: () => void
}

export function RecipeDrawer(props: RecipeDrawerProps): JSX.Element {
  const entries = Object.entries(props.recipe)

  return (
    <aside className={`recipe-drawer ${props.open ? 'recipe-drawer-open' : ''}`}>
      <div className="drawer-header">
        <h2>创作调色盘</h2>
        <button type="button" onClick={props.onClose}>
          收起
        </button>
      </div>

      {entries.length === 0 ? (
        <div className="drawer-empty">小篮子空空的，去点几个颜色进来吧。</div>
      ) : (
        <div className="drawer-list">
          {entries.map(([code, quantity]) => (
            <div key={code} className="drawer-item">
              <div className="drawer-color-meta">
                <span
                  className="drawer-color-dot"
                  style={{ backgroundColor: props.inventory[code] ? getCardColor(props.inventory[code]) : '#fbcfe8' }}
                ></span>
                <span>{code}</span>
              </div>

              <div className="drawer-mode-switch">
                <button
                  type="button"
                  className={quantity.mode === 'add' ? 'mode-active' : ''}
                  onClick={() => props.onSetMode(code, 'add')}
                >
                  +
                </button>
                <button
                  type="button"
                  className={quantity.mode === 'subtract' ? 'mode-active' : ''}
                  onClick={() => props.onSetMode(code, 'subtract')}
                >
                  -
                </button>
              </div>

              <input
                type="text"
                inputMode="numeric"
                value={quantity.amountText}
                onChange={(event) => props.onSetAmountText(code, event.target.value.replace(/\D/g, ''))}
              />

              <button type="button" onClick={() => props.onRemove(code)}>
                移除
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="drawer-footer">
        <button type="button" className="clear-btn" onClick={props.onClearAll} disabled={entries.length === 0}>
          一键移除
        </button>
        <button type="button" className="consume-btn" onClick={props.onConsume} disabled={entries.length === 0}>
          一键消耗
        </button>
      </div>
    </aside>
  )
}






