import type { JSX, ReactNode } from 'react'
import { Settings } from 'lucide-react'
import { TitleBar } from './TitleBar'
import type { StockFilter } from '../../../shared/inventory'
import type { LetterFilter, SortDirection, SortMode } from '../lib/inventory'

interface AppShellProps {
  query: string
  onQueryChange: (nextValue: string) => void
  filter: StockFilter
  onFilterChange: (nextValue: StockFilter) => void
  selectedLetters: LetterFilter[]
  onToggleLetter: (letter: LetterFilter) => void
  onResetLetterFilter: () => void
  sortMode: SortMode
  onSortModeChange: (nextValue: SortMode) => void
  sortDirection: SortDirection
  onSortDirectionChange: (nextValue: SortDirection) => void
  globalThreshold: number
  onGlobalThresholdChange: (nextValue: number) => void
  onOpenHistory: () => void
  onOpenSettings: () => void
  onToggleRecipe: () => void
  recipeOpen: boolean
  children: ReactNode
}

const filters: Array<{ value: StockFilter; label: string }> = [
  { value: 'all', label: '全部' },
  { value: 'in-stock', label: '仅看有货' },
  { value: 'out-of-stock', label: '仅看缺货' },
  { value: 'low-stock', label: '仅看低库存' }
]

const letterFilters: LetterFilter[] = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'M']

export function AppShell(props: AppShellProps): JSX.Element {
  return (
    <div className={`app-shell ${props.recipeOpen ? 'recipe-open' : ''}`}>
      <TitleBar />
      <header className="top-bar">
        <div className="title-group">
          <h1>拼兜兜 PinPocket</h1>
          <p>给你的 221 色豆豆一个可爱的库存小家</p>
        </div>

        <div className="toolbar">
          <input
            value={props.query}
            onChange={(event) => props.onQueryChange(event.target.value)}
            className="search-input"
            placeholder="搜索色号，比如 A / B12"
          />

          <div className="chip-group">
            {filters.map((item) => (
              <button
                key={item.value}
                type="button"
                className={`chip ${props.filter === item.value ? 'chip-active' : ''}`}
                onClick={() => props.onFilterChange(item.value)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="chip-group">
            {letterFilters.map((letter) => (
              <button
                key={letter}
                type="button"
                className={`chip ${props.selectedLetters.includes(letter) ? 'chip-active' : ''}`}
                onClick={() => props.onToggleLetter(letter)}
              >
                {letter}
              </button>
            ))}
            <button type="button" className="secondary-btn" onClick={props.onResetLetterFilter}>
              重置筛选
            </button>
          </div>

          <label className="threshold-input-wrap">
            排序
            <select
              className="sort-select"
              value={props.sortMode}
              onChange={(event) => props.onSortModeChange(event.target.value as SortMode)}
            >
              <option value="code">按色号</option>
              <option value="count">按库存数量</option>
            </select>
          </label>

          <label className="threshold-input-wrap">
            顺序
            <select
              className="sort-select"
              value={props.sortDirection}
              onChange={(event) => props.onSortDirectionChange(event.target.value as SortDirection)}
            >
              <option value="asc">升序</option>
              <option value="desc">降序</option>
            </select>
          </label>

          <label className="threshold-input-wrap">
            全局预警线
            <input
              min={0}
              type="number"
              value={props.globalThreshold}
              onChange={(event) => props.onGlobalThresholdChange(Number(event.target.value))}
            />
          </label>

          <button type="button" className="secondary-btn" onClick={props.onOpenHistory}>
            历史记录
          </button>

          <button type="button" className="icon-btn" onClick={props.onOpenSettings} title="设置">
            <Settings size={16} />
            设置
          </button>

          <button type="button" className="primary-btn" onClick={props.onToggleRecipe}>
            {props.recipeOpen ? '收起调色盘' : '开始新创作'}
          </button>
        </div>
      </header>

      <main>{props.children}</main>
    </div>
  )
}










