import type { JSX } from 'react'

export function TitleBar(): JSX.Element {
  return (
    <div className="title-bar">
      <div className="title-bar-drag">PinPocket</div>
      <div className="title-actions">
        <button type="button" onClick={() => void window.api.minimizeWindow()}>
          _
        </button>
        <button type="button" onClick={() => void window.api.toggleMaximizeWindow()}>
          []
        </button>
        <button type="button" className="close-action" onClick={() => void window.api.closeWindow()}>
          x
        </button>
      </div>
    </div>
  )
}

