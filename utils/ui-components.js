/**
 * Chronos UI Components Library
 * Provides reusable UI components for loading states, error handling, and accessibility
 */

/**
 * Promote the third-party stylesheets that ship with media="print".
 *
 * Both extension pages defer Google Fonts and Font Awesome this way so that
 * neither CDN can block the first paint. A plain render-blocking remote
 * stylesheet left the popup window blank until fonts.googleapis.com answered,
 * which read as "the popup takes forever to open". The usual
 * `onload="this.media='all'"` shortcut is unavailable: MV3's default CSP
 * (`script-src 'self'`) blocks inline event handler attributes outright.
 *
 * Call this as early as possible. Page modules are deferred, so their body runs
 * after the document has been parsed and getElementById is safe. If a page
 * script never runs the stylesheets stay inert, which is the deliberate
 * trade-off: unstyled glyphs beat a blank window.
 *
 * @param {string[]} [ids] ids of the <link> elements to promote
 */
export function promoteDeferredStylesheets(ids = ['font-stylesheet', 'fa-stylesheet']) {
  ids.forEach((id) => {
    const stylesheet = document.getElementById(id);
    if (stylesheet) stylesheet.media = 'all';
  });
}

export const LoadingState = {
  /**
   * @param {HTMLElement} element container to render into
   * @param {string} [message] written with textContent, never as markup
   */
  showSpinner(element, message = 'Loading...') {
    element.textContent = '';

    const block = document.createElement('div');
    block.style.textAlign = 'center';
    block.style.padding = '40px 20px';
    block.style.color = 'var(--text-light)';

    const icon = document.createElement('i');
    icon.className = 'fas fa-spinner fa-spin';
    icon.setAttribute('aria-hidden', 'true');
    icon.style.fontSize = '24px';
    icon.style.marginBottom = '12px';
    block.appendChild(icon);

    const label = document.createElement('div');
    label.style.fontSize = '14px';
    // textContent rather than an interpolated template: the message is often a
    // domain name, and browsing data must never be parsed as markup.
    label.textContent = message;
    block.appendChild(label);

    element.appendChild(block);
  },

  showSkeleton(element, lines = 3) {
    element.textContent = '';

    const block = document.createElement('div');
    block.style.padding = '16px';

    // .skeleton already owns the shimmer animation and takes its colours from
    // the theme tokens. The inline gradient this replaced hardcoded #f1f5f9,
    // which is the light-mode grey and reads as a bright band in dark mode.
    const lineCount = Math.max(0, lines);
    for (let index = 0; index < lineCount; index += 1) {
      const line = document.createElement('div');
      line.className = 'skeleton';
      line.style.height = '20px';
      line.style.width = index === lineCount - 1 ? '60%' : '100%';
      line.style.marginBottom = '8px';
      block.appendChild(line);
    }

    element.appendChild(block);
  },
};

/**
 * Shared renderer for the empty / error placeholder blocks.
 *
 * Built with DOM APIs rather than innerHTML: extension pages run under the
 * Manifest V3 default CSP (`script-src 'self'`), which blocks inline event
 * handler attributes such as onclick. Any interactive control therefore has to
 * be wired with addEventListener. Using textContent also means a message can
 * never be interpreted as markup.
 */
function renderStateBlock(element, options) {
  const {
    icon,
    iconOpacity = 0.8,
    color,
    message,
    submessage = '',
    actionLabel = '',
    onAction = null,
  } = options;

  element.textContent = '';

  const block = document.createElement('div');
  block.style.textAlign = 'center';
  block.style.padding = '40px 20px';
  block.style.color = color;

  const iconElement = document.createElement('i');
  iconElement.className = `fas ${icon}`;
  iconElement.setAttribute('aria-hidden', 'true');
  iconElement.style.fontSize = '48px';
  iconElement.style.marginBottom = '16px';
  iconElement.style.opacity = String(iconOpacity);
  block.appendChild(iconElement);

  const messageElement = document.createElement('div');
  messageElement.style.fontSize = '16px';
  messageElement.style.fontWeight = '500';
  if (submessage) messageElement.style.marginBottom = '8px';
  messageElement.textContent = message;
  block.appendChild(messageElement);

  if (submessage) {
    const submessageElement = document.createElement('div');
    submessageElement.style.fontSize = '14px';
    submessageElement.style.opacity = '0.8';
    submessageElement.textContent = submessage;
    block.appendChild(submessageElement);
  }

  if (actionLabel && typeof onAction === 'function') {
    const actionButton = document.createElement('button');
    actionButton.type = 'button';
    // .btn / .btn-primary live in shared.css, which both pages load. The
    // .primary-btn variant is only defined in options.css, so using it here
    // would leave this button unstyled when the state renders in the popup.
    actionButton.className = 'btn btn-primary';
    actionButton.textContent = actionLabel;
    actionButton.style.marginTop = '16px';
    actionButton.addEventListener('click', onAction);
    block.appendChild(actionButton);
  }

  element.appendChild(block);
}

export const ErrorState = {
  /**
   * @param {HTMLElement} element container to render into
   * @param {string} [message]
   * @param {Function|null} [onRetry] real callback, wired via addEventListener
   */
  show(element, message = 'Something went wrong', onRetry = null) {
    renderStateBlock(element, {
      icon: 'fa-exclamation-circle',
      iconOpacity: 0.8,
      color: 'var(--error-color, #e74c3c)',
      message,
      actionLabel: typeof onRetry === 'function' ? 'Retry' : '',
      onAction: onRetry,
    });
  }
};

export const EmptyState = {
  show(element, message = 'No data available', submessage = '') {
    renderStateBlock(element, {
      icon: 'fa-inbox',
      iconOpacity: 0.5,
      color: 'var(--text-light)',
      message,
      submessage,
    });
  }
};

export function debounce(func, wait) {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
}

export function throttle(func, limit) {
  let inThrottle;
  return function(...args) {
    if (!inThrottle) {
      func.apply(this, args);
      inThrottle = true;
      setTimeout(() => inThrottle = false, limit);
    }
  };
}

export const Modal = {
  previousFocus: null,
  keydownHandler: null,

  show(options) {
    const { title, message, confirmText = 'Confirm', cancelText = 'Cancel', onConfirm, onCancel } = options;
    
    let overlay = document.querySelector('.modal-overlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.className = 'modal-overlay';
      overlay.innerHTML = `
        <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title" aria-describedby="modal-message" tabindex="-1">
          <h2 id="modal-title" class="modal-title"></h2>
          <p id="modal-message" class="modal-message"></p>
          <div class="modal-actions">
            <button type="button" class="btn modal-cancel"></button>
            <button type="button" class="btn btn-primary modal-confirm"></button>
          </div>
        </div>
      `;
      const modalRoot = document.getElementById('modal-root') || document.body;
      modalRoot.appendChild(overlay);
    }

    if (this.keydownHandler) {
      overlay.removeEventListener('keydown', this.keydownHandler);
    }
    
    overlay.querySelector('.modal-title').textContent = title;
    overlay.querySelector('.modal-message').textContent = message;
    const confirmButton = overlay.querySelector('.modal-confirm');
    const cancelButton = overlay.querySelector('.modal-cancel');
    confirmButton.textContent = confirmText;
    cancelButton.textContent = cancelText;
    
    const handleConfirm = () => {
      this.hide();
      if (onConfirm) onConfirm();
    };
    
    const handleCancel = () => {
      this.hide();
      if (onCancel) onCancel();
    };
    
    confirmButton.onclick = handleConfirm;
    cancelButton.onclick = handleCancel;
    overlay.onclick = (e) => {
      if (e.target === overlay) handleCancel();
    };

    this.keydownHandler = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleCancel();
        return;
      }

      if (e.key !== 'Tab') return;

      const focusableElements = Array.from(
        overlay.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'),
      ).filter((element) => !element.disabled);

      if (focusableElements.length === 0) return;

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];

      if (e.shiftKey && document.activeElement === firstElement) {
        e.preventDefault();
        lastElement.focus();
      } else if (!e.shiftKey && document.activeElement === lastElement) {
        e.preventDefault();
        firstElement.focus();
      }
    };
    
    this.previousFocus = document.activeElement;
    overlay.addEventListener('keydown', this.keydownHandler);
    overlay.classList.add('active');
    overlay.querySelector('.modal').focus();
  },
  
  hide() {
    const overlay = document.querySelector('.modal-overlay');
    if (overlay) {
      overlay.classList.remove('active');
      if (this.keydownHandler) {
        overlay.removeEventListener('keydown', this.keydownHandler);
        this.keydownHandler = null;
      }
    }

    if (this.previousFocus && typeof this.previousFocus.focus === 'function') {
      this.previousFocus.focus();
      this.previousFocus = null;
    }
  }
};

export const Toast = {
  container: null,
  
  ensureContainer() {
    if (!this.container) {
      this.container = document.querySelector('.toast-container');
      if (!this.container) {
        this.container = document.createElement('div');
        this.container.className = 'toast-container';
        this.container.setAttribute('aria-live', 'polite');
        this.container.setAttribute('aria-atomic', 'false');
        document.body.appendChild(this.container);
      }
    }
  },
  
  show(message, type = 'info', duration = 3000) {
    this.ensureContainer();
    
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
    toast.textContent = message;
    this.container.appendChild(toast);
    
    setTimeout(() => {
      toast.classList.add('removing');
      setTimeout(() => toast.remove(), 300);
    }, duration);
  },
  
  success(message, duration) {
    this.show(message, 'success', duration);
  },
  
  error(message, duration) {
    this.show(message, 'error', duration);
  },
  
  info(message, duration) {
    this.show(message, 'info', duration);
  }
};
