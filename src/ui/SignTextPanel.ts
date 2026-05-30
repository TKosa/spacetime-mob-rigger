export interface SignTextPanelHandle {
  show(text: string): void;
  hide(): void;
  destroy(): void;
}

let sharedPanel: SignTextPanelHandle | null = null;

export function showSignTextPanel(text: string): void {
  if (!sharedPanel) {
    sharedPanel = createSignTextPanel();
  }
  sharedPanel.show(text);
}

export function destroySharedSignTextPanel(): void {
  sharedPanel?.destroy();
  sharedPanel = null;
}

export function createSignTextPanel(): SignTextPanelHandle {
  const overlay = document.createElement('div');
  overlay.className = 'sign-text-panel-overlay';
  Object.assign(overlay.style, {
    position: 'fixed',
    inset: '0',
    display: 'none',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'rgba(10, 8, 5, 0.34)',
    zIndex: '6900',
    pointerEvents: 'auto',
  });

  const panel = document.createElement('div');
  panel.className = 'sign-text-panel';
  Object.assign(panel.style, {
    width: 'min(560px, calc(100vw - 32px))',
    maxHeight: 'min(420px, calc(100vh - 48px))',
    position: 'relative',
    display: 'flex',
    flexDirection: 'column',
    padding: '28px 34px 30px',
    borderRadius: '8px',
    border: '3px solid #5a3518',
    color: '#2b1608',
    background: [
      'linear-gradient(90deg, rgba(255,255,255,0.10), rgba(0,0,0,0.10))',
      'repeating-linear-gradient(0deg, #9a632e 0px, #a66f38 18px, #8b5527 38px, #b77b3e 56px)',
    ].join(', '),
    boxShadow: '0 0 0 2px #2f1a0c inset, 0 16px 48px rgba(0, 0, 0, 0.55)',
  });

  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.setAttribute('aria-label', 'Close sign text');
  closeButton.textContent = 'x';
  Object.assign(closeButton.style, {
    position: 'absolute',
    top: '8px',
    right: '12px',
    width: '20px',
    height: '20px',
    padding: '0',
    border: '0',
    background: 'transparent',
    color: '#b91c16',
    fontSize: '1.05rem',
    fontWeight: '800',
    lineHeight: '20px',
    cursor: 'pointer',
    textShadow: '0 1px 0 rgba(48, 15, 7, 0.7)',
  });

  const textEl = document.createElement('div');
  Object.assign(textEl.style, {
    overflowY: 'auto',
    whiteSpace: 'pre-wrap',
    overflowWrap: 'anywhere',
    lineHeight: '1.55',
    fontSize: '1.18rem',
    fontWeight: '700',
    letterSpacing: '0.01em',
    padding: '12px 14px 8px 10px',
    borderRadius: '6px',
    color: '#f6deb1',
    background: 'linear-gradient(180deg, rgba(27, 14, 6, 0.44), rgba(16, 8, 3, 0.28))',
    textShadow: [
      '-1px -1px 0 rgba(0, 0, 0, 0.98)',
      '0 -1px 0 rgba(0, 0, 0, 0.98)',
      '1px -1px 0 rgba(0, 0, 0, 0.98)',
      '-1px 0 0 rgba(0, 0, 0, 0.98)',
      '1px 0 0 rgba(0, 0, 0, 0.98)',
      '-1px 1px 0 rgba(0, 0, 0, 0.98)',
      '0 1px 0 rgba(0, 0, 0, 0.98)',
      '1px 1px 0 rgba(0, 0, 0, 0.98)',
      '0 0 10px rgba(0, 0, 0, 0.28)',
    ].join(', '),
  });

  panel.append(closeButton, textEl);
  overlay.appendChild(panel);
  document.body.appendChild(overlay);

  const hide = (): void => {
    overlay.style.display = 'none';
  };

  closeButton.addEventListener('click', hide);
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) {
      hide();
    }
  });

  const handleKeyDown = (event: KeyboardEvent): void => {
    if (overlay.style.display !== 'flex') {
      return;
    }
    event.stopPropagation();
    if (event.key === 'Escape' || event.key === 'Enter') {
      hide();
    }
  };
  window.addEventListener('keydown', handleKeyDown, true);

  return {
    show(text: string): void {
      textEl.textContent = text;
      overlay.style.display = 'flex';
      closeButton.focus();
    },
    hide,
    destroy(): void {
      window.removeEventListener('keydown', handleKeyDown, true);
      overlay.remove();
    },
  };
}
