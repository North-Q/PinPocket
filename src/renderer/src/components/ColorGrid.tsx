import type { JSX } from 'react'
import type { ColorCardItem } from '../lib/inventory'
import { getCardColor } from '../lib/inventory'

interface ColorGridProps {
  cards: ColorCardItem[]
  recipeModeEnabled: boolean
  onSelectCard: (code: string) => void
  onAddToRecipe: (code: string) => void
}

export function ColorGrid(props: ColorGridProps): JSX.Element {
  if (props.cards.length === 0) {
    return (
      <div className="empty-state">
        <p>没有找到这个色号的豆豆哦～</p>
      </div>
    )
  }

  return (
    <section className="color-grid">
      {props.cards.map((card) => (
        <article
          key={card.code}
          className={`color-card ${card.isLowStock ? 'color-card-low' : ''} ${card.isOutOfStock ? 'color-card-out' : ''}`}
          onClick={() => props.onSelectCard(card.code)}
          role="button"
          tabIndex={0}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              props.onSelectCard(card.code)
            }
          }}
        >
          {props.recipeModeEnabled ? (
            <button
              type="button"
              className="add-recipe-btn"
              onClick={(event) => {
                event.stopPropagation()
                props.onAddToRecipe(card.code)
              }}
            >
              + 调色盘
            </button>
          ) : null}

          <div className="bead" style={{ backgroundColor: getCardColor(card.item) }}>
            {card.isLowStock ? <span className="low-tag">{card.isOutOfStock ? '缺货' : '低库存'}</span> : null}
          </div>
          <h3>{card.code}</h3>
          <p>{card.item.count} 颗</p>
        </article>
      ))}
    </section>
  )
}






