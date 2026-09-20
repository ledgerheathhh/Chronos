/**
 * Chronos UI Components Library
 * Provides reusable UI components for loading states, error handling, and accessibility
 */

export const LoadingState = {
  showSpinner(element, message = 'Loading...') {
    element.innerHTML = `
      <div style="text-align: center; padding: 40px 20px; color: var(--text-light);">
        <i class="fas fa-spinner fa-spin" style="font-size: 24px; margin-bottom: 12px;"></i>
        <div style="font-size: 14px;">${message}</div>
      </div>
    `;
  },

  showSkeleton(element, lines = 3) {
    const skeletonHTML = Array(lines).fill(0).map((_, i) => `
      <div style="
        height: 20px;
        width: ${i === lines - 1 ? '60%' : '100%'};
        margin-bottom: 8px;
        background: linear-gradient(90deg, var(--border-color) 25%, #f1f5f9 50%, var(--border-color) 75%);
        background-size: 200% 100%;
        animation: skeleton-loading 1.5s infinite;
        border-radius: var(--radius-sm);
      "></div>
    `).join('');
    
    element.innerHTML = `<div style="padding: 16px;">${skeletonHTML}</div>`;
  }
};

export const ErrorState = {
  show(element, message = 'Something went wrong', retryFn = null) {
    const retryButton = retryFn ? `
      <button onclick="(${retryFn})()" style="
        margin-top: 16px;
        padding: 8px 16px;
        background-color: var(--primary-color);
        color: white;
        border: none;
        border-radius: var(--radius-sm);
        cursor: pointer;
        font-size: 14px;
      ">Retry</button>
    ` : '';
    
    element.innerHTML = `
      <div style="text-align: center; padding: 40px 20px; color: var(--error-color, #e74c3c);">
        <i class="fas fa-exclamation-circle" style="font-size: 48px; margin-bottom: 16px; opacity: 0.8;"></i>
        <div style="font-size: 16px; font-weight: 500;">${message}</div>
        ${retryButton}
      </div>
    `;
  }
};

export const EmptyState = {
  show(element, message = 'No data available', submessage = '') {
    element.innerHTML = `
      <div style="text-align: center; padding: 40px 20px; color: var(--text-light);">
        <i class="fas fa-inbox" style="font-size: 48px; margin-bottom: 16px; opacity: 0.5;"></i>
        <div style="font-size: 16px; font-weight: 500; margin-bottom: 8px;">${message}</div>
        ${submessage ? `<div style="font-size: 14px; opacity: 0.8;">${submessage}</div>` : ''}
      </div>
    `;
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
