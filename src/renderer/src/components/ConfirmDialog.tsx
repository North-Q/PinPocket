import type { JSX } from 'react'

interface ConfirmDialogProps {
  title: string
  message: string
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmDialog(props: ConfirmDialogProps): JSX.Element {
  return (
    <div className="confirm-backdrop" onClick={props.onCancel}>
      <div className="confirm-dialog" onClick={(event) => event.stopPropagation()}>
        <h3>{props.title}</h3>
        <p>{props.message}</p>
        <div className="confirm-actions">
          <button type="button" className="confirm-cancel" onClick={props.onCancel}>
            取消
          </button>
          <button type="button" className="confirm-ok" onClick={props.onConfirm}>
            确认
          </button>
        </div>
      </div>
    </div>
  )
}

