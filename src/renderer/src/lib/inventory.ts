import type { AppData, InventoryItem, StockFilter } from '../../../shared/inventory'

export type LetterFilter =
  | 'A'
  | 'B'
  | 'C'
  | 'D'
  | 'E'
  | 'F'
  | 'G'
  | 'H'
  | 'M'
export type SortMode = 'code' | 'count'
export type SortDirection = 'asc' | 'desc'

export interface ColorCardItem {
  code: string
  item: InventoryItem
  isLowStock: boolean
  isOutOfStock: boolean
}

function toRgbString(rgb: [number, number, number]): string {
  return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`
}

export function getCardColor(item: InventoryItem): string {
  return toRgbString(item.rgb)
}

export function getItemThreshold(data: AppData, item: InventoryItem): number {
  const rawThreshold = item.customThreshold ?? data.settings.globalThreshold
  if (!Number.isFinite(rawThreshold) || rawThreshold < 0) {
    return 1000
  }

  return Math.floor(rawThreshold)
}

export function isLowStock(data: AppData, item: InventoryItem): boolean {
  return item.count <= getItemThreshold(data, item)
}

function parseColorCode(code: string): { letter: string; index: number } {
  const match = code.toUpperCase().match(/^([A-Z])(\d+)$/)
  if (!match) {
    return { letter: code.toUpperCase(), index: Number.MAX_SAFE_INTEGER }
  }

  return {
    letter: match[1],
    index: Number.parseInt(match[2], 10)
  }
}

function compareColorCode(leftCode: string, rightCode: string): number {
  const left = parseColorCode(leftCode)
  const right = parseColorCode(rightCode)

  if (left.letter !== right.letter) {
    return left.letter.localeCompare(right.letter)
  }

  if (left.index !== right.index) {
    return left.index - right.index
  }

  return leftCode.localeCompare(rightCode)
}

export function buildVisibleCards(
  data: AppData,
  query: string,
  filter: StockFilter,
  selectedLetters: LetterFilter[],
  sortMode: SortMode,
  sortDirection: SortDirection
): ColorCardItem[] {
  const normalizedQuery = query.trim().toUpperCase()

  return Object.entries(data.inventory)
    .filter(([code, item]) => {
      if (normalizedQuery && !code.includes(normalizedQuery)) {
        return false
      }

      if (filter === 'in-stock' && item.count <= 0) {
        return false
      }

      if (filter === 'out-of-stock' && item.count > 0) {
        return false
      }

      if (filter === 'low-stock' && !isLowStock(data, item)) {
        return false
      }

      if (selectedLetters.length > 0 && !selectedLetters.some((letter) => code.startsWith(letter))) {
        return false
      }

      return true
    })
    .sort(([leftCode, leftItem], [rightCode, rightItem]) => {
      const directionFactor = sortDirection === 'asc' ? 1 : -1

      if (sortMode === 'count') {
        return (
          (leftItem.count - rightItem.count) * directionFactor ||
          compareColorCode(leftCode, rightCode) * directionFactor
        )
      }

      return compareColorCode(leftCode, rightCode) * directionFactor
    })
    .map(([code, item]) => ({
      code,
      item,
      isLowStock: isLowStock(data, item),
      isOutOfStock: item.count === 0
    }))
}








