import type { JSX } from 'react'

interface ToastUndoProps {
  text: string
  undoableLogId?: string
  onUndo: (logId: string) => void
  onClose: () => void
}

export function ToastUndo(props: ToastUndoProps): JSX.Element {
  const undoableLogId = props.undoableLogId

  return (
    <div className="toast-undo">
      <span>{props.text}</span>
      {undoableLogId ? (
        <button type="button" onClick={() => props.onUndo(undoableLogId)}>
          撤销
        </button>
      ) : null}
      <button type="button" onClick={props.onClose}>
        ×
      </button>
    </div>
  )
}



