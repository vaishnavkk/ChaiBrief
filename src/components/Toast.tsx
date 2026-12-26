interface ToastProps {
  message: string | null;
  visible: boolean;
}

export function Toast({ message, visible }: ToastProps) {
  return (
    <div
      className={`toast${visible && message ? ' toast--visible' : ''}`}
      role="status"
      aria-live="polite"
      aria-hidden={!visible || !message}
    >
      {message}
    </div>
  );
}
