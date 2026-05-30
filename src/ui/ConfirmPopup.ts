import { t } from '../i18n';

export interface ConfirmPopupShowOptions {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
}

export interface ConfirmPopupHandle {
  show(options: ConfirmPopupShowOptions): Promise<boolean>;
  hide(): void;
  destroy(): void;
}

export function createConfirmPopup(): ConfirmPopupHandle {
  let resolver: ((result: boolean) => void) | null = null;

  const overlay = document.createElement('div');
  overlay.className = 'confirm-popup-overlay';
  Object.assign(overlay.style, {
    position: 'fixed',
    inset: '0',
    display: 'none',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'rgba(4, 6, 10, 0.72)',
    backdropFilter: 'blur(2px)',
    zIndex: '7000',
  });

  const container = document.createElement('div');
  container.className = 'confirm-popup-container';
  Object.assign(container.style, {
    width: 'min(520px, calc(100vw - 32px))',
    minHeight: '220px',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
    gap: '18px',
    padding: '22px 24px 20px',
    color: '#f8e7a8',
    background: 'linear-gradient(180deg, #17120d 0%, #0f0b08 100%)',
    border: '2px solid #6d5326',
    borderRadius: '14px',
    boxShadow: '0 0 0 2px #2d2110 inset, 0 0 0 5px rgba(135, 101, 40, 0.35), 0 20px 48px rgba(0, 0, 0, 0.68)',
    pointerEvents: 'auto',
  });

  const header = document.createElement('div');
  Object.assign(header.style, {
    display: 'flex',
    flexDirection: 'column',
    gap: '10px',
  });

  const titleEl = document.createElement('div');
  Object.assign(titleEl.style, {
    fontSize: '1.35rem',
    fontWeight: '700',
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
    textAlign: 'center',
    color: '#f6d37a',
    textShadow: '0 1px 0 #000000, 0 0 12px rgba(246, 211, 122, 0.18)',
  });

  const divider = document.createElement('div');
  Object.assign(divider.style, {
    height: '2px',
    background: 'linear-gradient(90deg, transparent 0%, #7a5e2a 18%, #d9b96c 50%, #7a5e2a 82%, transparent 100%)',
  });

  const messageEl = document.createElement('div');
  Object.assign(messageEl.style, {
    fontSize: '1.05rem',
    lineHeight: '1.55',
    textAlign: 'center',
    color: '#efe2bf',
    whiteSpace: 'pre-wrap',
    textShadow: '0 1px 0 rgba(0, 0, 0, 0.9)',
  });

  const footer = document.createElement('div');
  Object.assign(footer.style, {
    display: 'flex',
    justifyContent: 'center',
    gap: '14px',
  });

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  Object.assign(cancelBtn.style, {
    minWidth: '148px',
    padding: '11px 18px',
    borderRadius: '10px',
    border: '1px solid #61524a',
    background: 'linear-gradient(180deg, #4a4034 0%, #2f2822 100%)',
    color: '#f1e6d0',
    fontSize: '1rem',
    fontWeight: '700',
    letterSpacing: '0.03em',
    cursor: 'pointer',
    boxShadow: '0 1px 0 rgba(255, 255, 255, 0.08) inset, 0 4px 10px rgba(0, 0, 0, 0.28)',
  });

  const confirmBtn = document.createElement('button');
  confirmBtn.type = 'button';
  Object.assign(confirmBtn.style, {
    minWidth: '148px',
    padding: '11px 18px',
    borderRadius: '10px',
    border: '1px solid #8b6d27',
    background: 'linear-gradient(180deg, #8b6725 0%, #5f4516 100%)',
    color: '#fff3c5',
    fontSize: '1rem',
    fontWeight: '700',
    letterSpacing: '0.03em',
    cursor: 'pointer',
    boxShadow: '0 1px 0 rgba(255, 255, 255, 0.14) inset, 0 4px 10px rgba(0, 0, 0, 0.34)',
  });

  header.append(titleEl, divider, messageEl);
  footer.append(cancelBtn, confirmBtn);
  container.append(header, footer);
  overlay.appendChild(container);
  document.body.appendChild(overlay);

  function resolve(result: boolean): void {
    const nextResolver = resolver;
    resolver = null;
    overlay.style.display = 'none';
    if (nextResolver) {
      nextResolver(result);
    }
  }

  cancelBtn.addEventListener('click', () => resolve(false));
  confirmBtn.addEventListener('click', () => resolve(true));
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) {
      resolve(false);
    }
  });
  const handleKeyDown = (event: KeyboardEvent): void => {
    if (overlay.style.display !== 'flex') {
      return;
    }
    event.stopPropagation();
    if (event.key === 'Escape') {
      resolve(false);
    } else if (event.key === 'Enter') {
      resolve(true);
    }
  };
  window.addEventListener('keydown', handleKeyDown, true);

  return {
    show(options: ConfirmPopupShowOptions): Promise<boolean> {
      if (resolver) {
        resolver(false);
      }
      titleEl.textContent = options.title ?? 'Warning';
      messageEl.textContent = options.message;
      cancelBtn.textContent = options.cancelLabel ?? t('textInput.cancel');
      confirmBtn.textContent = options.confirmLabel ?? t('textInput.confirm');
      overlay.style.display = 'flex';
      confirmBtn.focus();
      return new Promise<boolean>((nextResolve) => {
        resolver = nextResolve;
      });
    },
    hide(): void {
      resolve(false);
    },
    destroy(): void {
      resolve(false);
      window.removeEventListener('keydown', handleKeyDown, true);
      overlay.remove();
    },
  };
}
