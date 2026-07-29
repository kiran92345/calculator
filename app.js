/**
 * ============================================================================
 * PRECISION CALCULATOR ENGINE & CONTROLLER
 * Apple/Linear-inspired minimal, accessible, zero-floating-point error calculator.
 * ============================================================================
 */

/* ----------------------------------------------------------------------------
 * 1. PRECISE DECIMAL MATH ENGINE
 * Eliminates IEEE 754 floating point issues (e.g. 0.1 + 0.2 = 0.3)
 * ---------------------------------------------------------------------------- */
class DecimalMath {
  /**
   * Helper to get count of decimal places in a number/string
   */
  static getDecimalPlaces(num) {
    const str = String(num);
    if (str.includes('e-')) {
      const exp = parseInt(str.split('e-')[1], 10);
      return exp;
    }
    const match = str.match(/(?:\.(\d+))?$/);
    return match && match[1] ? match[1].length : 0;
  }

  /**
   * Formats numbers to prevent floating-point precision noise
   */
  static clean(num, maxDecimals = 10) {
    if (isNaN(num) || !isFinite(num)) return num;
    
    // Round to max precision to eliminate floating point glitches
    const factor = Math.pow(10, maxDecimals);
    const rounded = Math.round((num + Number.EPSILON) * factor) / factor;
    return parseFloat(rounded.toFixed(maxDecimals));
  }

  static add(a, b) {
    const decA = DecimalMath.getDecimalPlaces(a);
    const decB = DecimalMath.getDecimalPlaces(b);
    const factor = Math.pow(10, Math.max(decA, decB));
    const result = (Math.round(a * factor) + Math.round(b * factor)) / factor;
    return DecimalMath.clean(result);
  }

  static subtract(a, b) {
    const decA = DecimalMath.getDecimalPlaces(a);
    const decB = DecimalMath.getDecimalPlaces(b);
    const factor = Math.pow(10, Math.max(decA, decB));
    const result = (Math.round(a * factor) - Math.round(b * factor)) / factor;
    return DecimalMath.clean(result);
  }

  static multiply(a, b) {
    const decA = DecimalMath.getDecimalPlaces(a);
    const decB = DecimalMath.getDecimalPlaces(b);
    const factorA = Math.pow(10, decA);
    const factorB = Math.pow(10, decB);
    const intA = Math.round(a * factorA);
    const intB = Math.round(b * factorB);
    const result = (intA * intB) / (factorA * factorB);
    return DecimalMath.clean(result);
  }

  static divide(a, b) {
    if (b === 0) {
      throw new Error('Cannot divide by 0');
    }
    return DecimalMath.clean(a / b, 10);
  }

  static percent(value, base = null) {
    if (base !== null) {
      return DecimalMath.multiply(base, DecimalMath.divide(value, 100));
    }
    return DecimalMath.divide(value, 100);
  }
}

/* ----------------------------------------------------------------------------
 * 2. CALCULATOR STATE MACHINE
 * ---------------------------------------------------------------------------- */
class CalculatorEngine {
  constructor() {
    this.reset();
  }

  reset() {
    this.displayValue = '0';
    this.firstOperand = null;
    this.operator = null;
    this.waitingForSecondOperand = false;
    this.subDisplayValue = '';
    this.isError = false;
    this.justCalculated = false;
  }

  inputDigit(digit) {
    if (this.isError) this.reset();

    if (this.waitingForSecondOperand) {
      this.displayValue = digit;
      this.waitingForSecondOperand = false;
    } else {
      if (this.justCalculated) {
        this.displayValue = digit;
        this.justCalculated = false;
      } else {
        // Enforce max 12 digits input length
        const rawDigits = this.displayValue.replace(/[-.]/g, '');
        if (rawDigits.length >= 12) return;
        
        this.displayValue = this.displayValue === '0' ? digit : this.displayValue + digit;
      }
    }
  }

  inputDecimal() {
    if (this.isError) this.reset();

    if (this.waitingForSecondOperand || this.justCalculated) {
      this.displayValue = '0.';
      this.waitingForSecondOperand = false;
      this.justCalculated = false;
      return;
    }

    if (!this.displayValue.includes('.')) {
      this.displayValue += '.';
    }
  }

  inputNegate() {
    if (this.isError || this.displayValue === '0') return;
    if (this.displayValue.startsWith('-')) {
      this.displayValue = this.displayValue.slice(1);
    } else {
      this.displayValue = '-' + this.displayValue;
    }
  }

  inputPercent() {
    if (this.isError) return;
    const current = parseFloat(this.displayValue);

    if (this.firstOperand !== null && this.operator) {
      // Calculate percentage of first operand
      const percentVal = DecimalMath.percent(current, this.firstOperand);
      this.displayValue = String(percentVal);
    } else {
      // Calculate simple percent
      const percentVal = DecimalMath.percent(current);
      this.displayValue = String(percentVal);
    }
  }

  inputBackspace() {
    if (this.isError || this.waitingForSecondOperand || this.justCalculated) return;

    if (this.displayValue.length === 1 || (this.displayValue.length === 2 && this.displayValue.startsWith('-'))) {
      this.displayValue = '0';
    } else {
      this.displayValue = this.displayValue.slice(0, -1);
    }
  }

  handleOperator(nextOperator) {
    if (this.isError) return;

    const inputValue = parseFloat(this.displayValue);

    if (this.operator && this.waitingForSecondOperand) {
      this.operator = nextOperator;
      this.updateSubDisplay();
      return;
    }

    if (this.firstOperand === null && !isNaN(inputValue)) {
      this.firstOperand = inputValue;
    } else if (this.operator) {
      try {
        const result = this.calculate(this.firstOperand, inputValue, this.operator);
        this.displayValue = String(result);
        this.firstOperand = result;
      } catch (err) {
        this.setError(err.message);
        return;
      }
    }

    this.waitingForSecondOperand = true;
    this.operator = nextOperator;
    this.justCalculated = false;
    this.updateSubDisplay();
  }

  calculate(first, second, op) {
    switch (op) {
      case '+': return DecimalMath.add(first, second);
      case '−':
      case '-': return DecimalMath.subtract(first, second);
      case '×':
      case '*': return DecimalMath.multiply(first, second);
      case '÷':
      case '/': return DecimalMath.divide(first, second);
      default: return second;
    }
  }

  equals() {
    if (this.isError || this.operator === null || this.waitingForSecondOperand) return null;

    const secondOperand = parseFloat(this.displayValue);
    const expressionStr = `${this.formatNumber(this.firstOperand)} ${this.operator} ${this.formatNumber(secondOperand)} =`;

    try {
      const result = this.calculate(this.firstOperand, secondOperand, this.operator);
      const resultStr = String(result);
      
      this.subDisplayValue = expressionStr;
      this.displayValue = resultStr;
      this.firstOperand = null;
      this.operator = null;
      this.waitingForSecondOperand = false;
      this.justCalculated = true;

      return {
        expression: expressionStr,
        result: this.formatNumber(result)
      };
    } catch (err) {
      this.setError(err.message);
      return null;
    }
  }

  setError(msg) {
    this.isError = true;
    this.displayValue = msg;
    this.subDisplayValue = '';
    this.firstOperand = null;
    this.operator = null;
  }

  updateSubDisplay() {
    if (this.firstOperand !== null && this.operator) {
      this.subDisplayValue = `${this.formatNumber(this.firstOperand)} ${this.operator}`;
    }
  }

  formatNumber(val) {
    if (val === null || val === undefined) return '';
    const num = typeof val === 'number' ? val : parseFloat(val);
    if (isNaN(num)) return String(val);
    
    // Format with commas for thousands if appropriate
    const parts = String(num).split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.join('.');
  }
}

/* ----------------------------------------------------------------------------
 * 3. HISTORY MANAGER
 * Handles localStorage reading, saving, and rendering
 * ---------------------------------------------------------------------------- */
class HistoryManager {
  constructor(onSelectCallback) {
    this.storageKey = 'precision_calculator_history';
    this.history = this.loadHistory();
    this.onSelectCallback = onSelectCallback;
    
    this.drawerEl = document.getElementById('history-drawer');
    this.overlayEl = document.getElementById('drawer-overlay');
    this.listEl = document.getElementById('history-list');
    this.clearBtn = document.getElementById('clear-history-btn');
    
    this.initEvents();
    this.render();
  }

  loadHistory() {
    try {
      const data = localStorage.getItem(this.storageKey);
      return data ? JSON.parse(data) : [];
    } catch (e) {
      return [];
    }
  }

  saveHistory() {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(this.history));
    } catch (e) {}
  }

  addEntry(expression, result) {
    const entry = {
      id: Date.now(),
      expression,
      result
    };
    this.history.unshift(entry);
    if (this.history.length > 30) this.history.pop();
    this.saveHistory();
    this.render();
  }

  clear() {
    this.history = [];
    this.saveHistory();
    this.render();
  }

  initEvents() {
    document.getElementById('history-toggle-btn').addEventListener('click', () => this.open());
    document.getElementById('close-drawer-btn').addEventListener('click', () => this.close());
    this.overlayEl.addEventListener('click', () => this.close());

    this.clearBtn.addEventListener('click', () => this.clear());

    this.listEl.addEventListener('click', (e) => {
      const item = e.target.closest('.history-item');
      if (item) {
        const resultVal = item.getAttribute('data-result');
        if (resultVal && this.onSelectCallback) {
          this.onSelectCallback(resultVal);
          this.close();
        }
      }
    });
  }

  open() {
    this.drawerEl.classList.add('active');
    this.overlayEl.classList.add('active');
    this.drawerEl.setAttribute('aria-hidden', 'false');
    this.overlayEl.setAttribute('aria-hidden', 'false');
  }

  close() {
    this.drawerEl.classList.remove('active');
    this.overlayEl.classList.remove('active');
    this.drawerEl.setAttribute('aria-hidden', 'true');
    this.overlayEl.setAttribute('aria-hidden', 'true');
  }

  render() {
    if (this.history.length === 0) {
      this.listEl.innerHTML = `
        <div class="history-empty">
          <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="10"/>
            <polyline points="12 6 12 12 16 14"/>
          </svg>
          <p>No history yet</p>
          <span>Calculations will appear here as you compute.</span>
        </div>
      `;
      this.clearBtn.disabled = true;
      return;
    }

    this.clearBtn.disabled = false;
    this.listEl.innerHTML = this.history.map(item => `
      <div class="history-item" data-result="${item.result.replace(/,/g, '')}" tabindex="0" role="button" aria-label="Use result ${item.result}">
        <span class="history-expression">${item.expression}</span>
        <span class="history-result">${item.result}</span>
      </div>
    `).join('');
  }
}

/* ----------------------------------------------------------------------------
 * 4. UI CONTROLLER & EVENT LISTENERS
 * ---------------------------------------------------------------------------- */
class UIController {
  constructor() {
    this.engine = new CalculatorEngine();
    this.historyManager = new HistoryManager((resultVal) => this.handleHistorySelect(resultVal));

    // DOM Elements
    this.mainDisplayEl = document.getElementById('main-display');
    this.subDisplayEl = document.getElementById('sub-display');
    this.displayWrapperEl = document.getElementById('display-wrapper');
    this.copyTriggerEl = document.getElementById('copy-trigger');
    this.copyToastEl = document.getElementById('copy-toast');
    this.clearKeyEl = document.getElementById('key-clear');
    this.themeToggleBtn = document.getElementById('theme-toggle-btn');
    this.operatorKeys = document.querySelectorAll('.key-operator');

    this.initTheme();
    this.bindEvents();
    this.updateDisplay();
  }

  /* ---------------- Theme Management ---------------- */
  initTheme() {
    const savedTheme = localStorage.getItem('precision_calc_theme');
    if (savedTheme) {
      document.documentElement.setAttribute('data-theme', savedTheme);
    } else {
      const prefersLight = window.matchMedia('(prefers-color-scheme: light)').matches;
      document.documentElement.setAttribute('data-theme', prefersLight ? 'light' : 'dark');
    }

    this.themeToggleBtn.addEventListener('click', () => {
      const current = document.documentElement.getAttribute('data-theme');
      const next = current === 'light' ? 'dark' : 'light';
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem('precision_calc_theme', next);
    });
  }

  /* ---------------- Display Auto-Scaling ---------------- */
  updateDisplay() {
    let displayStr = this.engine.displayValue;

    // Check if error
    if (this.engine.isError) {
      this.mainDisplayEl.textContent = displayStr;
      this.subDisplayEl.innerHTML = '&nbsp;';
      this.triggerShake();
      this.updateClearButton();
      this.updateOperatorHighlight();
      return;
    }

    // Format number for display
    const formatted = this.formatDisplayString(displayStr);
    this.mainDisplayEl.textContent = formatted;
    
    // Sub-display update
    if (this.engine.subDisplayValue) {
      this.subDisplayEl.textContent = this.engine.subDisplayValue;
    } else {
      this.subDisplayEl.innerHTML = '&nbsp;';
    }

    // Dynamic Font Resizing based on character length
    const charLength = formatted.length;
    if (charLength > 12) {
      this.mainDisplayEl.style.fontSize = '1.4rem';
    } else if (charLength > 9) {
      this.mainDisplayEl.style.fontSize = '1.8rem';
    } else if (charLength > 7) {
      this.mainDisplayEl.style.fontSize = '2.2rem';
    } else {
      this.mainDisplayEl.style.fontSize = '2.8rem';
    }

    this.updateClearButton();
    this.updateOperatorHighlight();
  }

  formatDisplayString(str) {
    if (str === '' || str === '0') return '0';
    if (str.includes('e')) return str; // Exponential scientific notation

    const parts = str.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.join('.');
  }

  updateClearButton() {
    if (this.engine.displayValue !== '0' && !this.engine.justCalculated && !this.engine.isError) {
      this.clearKeyEl.textContent = 'C';
      this.clearKeyEl.setAttribute('aria-label', 'Clear entry');
    } else {
      this.clearKeyEl.textContent = 'AC';
      this.clearKeyEl.setAttribute('aria-label', 'All clear');
    }
  }

  updateOperatorHighlight() {
    this.operatorKeys.forEach(key => {
      const op = key.getAttribute('data-value');
      if (this.engine.operator === op && this.engine.waitingForSecondOperand) {
        key.classList.add('operator-active');
      } else {
        key.classList.remove('operator-active');
      }
    });
  }

  triggerShake() {
    this.displayWrapperEl.classList.remove('shake-error');
    // Force reflow
    void this.displayWrapperEl.offsetWidth;
    this.displayWrapperEl.classList.add('shake-error');
    setTimeout(() => {
      this.displayWrapperEl.classList.remove('shake-error');
    }, 500);
  }

  handleHistorySelect(resultVal) {
    this.engine.reset();
    this.engine.displayValue = resultVal;
    this.engine.justCalculated = true;
    this.updateDisplay();
  }

  /* ---------------- Copy to Clipboard ---------------- */
  copyToClipboard() {
    const rawVal = this.engine.displayValue;
    if (this.engine.isError || !rawVal) return;

    navigator.clipboard.writeText(rawVal).then(() => {
      this.showToast();
    }).catch(() => {
      // Fallback copy
      const input = document.createElement('input');
      input.value = rawVal;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      this.showToast();
    });
  }

  showToast() {
    this.copyToastEl.classList.add('toast-show');
    setTimeout(() => {
      this.copyToastEl.classList.remove('toast-show');
    }, 2000);
  }

  /* ---------------- Event Binding & Physical Keyboard ---------------- */
  bindEvents() {
    // Keypad Click Event Delegation
    document.querySelector('.calc-keypad').addEventListener('click', (e) => {
      const btn = e.target.closest('.key');
      if (!btn) return;

      const action = btn.getAttribute('data-action');
      const val = btn.getAttribute('data-value');

      this.executeAction(action, val);
    });

    // Copy result click listener
    this.copyTriggerEl.addEventListener('click', () => this.copyToClipboard());
    this.copyTriggerEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        this.copyToClipboard();
      }
    });

    // Physical Keyboard Input
    window.addEventListener('keydown', (e) => this.handlePhysicalKeyboard(e));
    window.addEventListener('keyup', (e) => this.handlePhysicalKeyboardUp(e));
  }

  executeAction(action, val = null) {
    switch (action) {
      case 'digit':
        this.engine.inputDigit(val);
        break;
      case 'decimal':
        this.engine.inputDecimal();
        break;
      case 'operator':
        this.engine.handleOperator(val);
        break;
      case 'equals':
        const res = this.engine.equals();
        if (res) {
          this.historyManager.addEntry(res.expression, res.result);
        }
        break;
      case 'clear':
        if (this.clearKeyEl.textContent === 'C') {
          this.engine.displayValue = '0';
        } else {
          this.engine.reset();
        }
        break;
      case 'negate':
        this.engine.inputNegate();
        break;
      case 'percent':
        this.engine.inputPercent();
        break;
      case 'backspace':
        this.engine.inputBackspace();
        break;
    }

    this.updateDisplay();
  }

  handlePhysicalKeyboard(e) {
    // Ignore when typing inside input elements or dialogs
    if (['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;

    let targetKeyId = null;

    if (e.key >= '0' && e.key <= '9') {
      this.executeAction('digit', e.key);
      targetKeyId = `key-${e.key}`;
    } else if (e.key === '.') {
      this.executeAction('decimal');
      targetKeyId = 'key-decimal';
    } else if (e.key === '+') {
      this.executeAction('operator', '+');
      targetKeyId = 'key-add';
    } else if (e.key === '-') {
      this.executeAction('operator', '−');
      targetKeyId = 'key-subtract';
    } else if (e.key === '*' || e.key.toLowerCase() === 'x') {
      this.executeAction('operator', '×');
      targetKeyId = 'key-multiply';
    } else if (e.key === '/') {
      e.preventDefault();
      this.executeAction('operator', '÷');
      targetKeyId = 'key-divide';
    } else if (e.key === '%') {
      this.executeAction('percent');
      targetKeyId = 'key-percent';
    } else if (e.key === 'Enter' || e.key === '=') {
      e.preventDefault();
      this.executeAction('equals');
      targetKeyId = 'key-equals';
    } else if (e.key === 'Backspace') {
      this.executeAction('backspace');
      targetKeyId = 'key-backspace';
    } else if (e.key === 'Escape') {
      this.engine.reset();
      this.updateDisplay();
      targetKeyId = 'key-clear';
    } else if (e.key.toLowerCase() === 'c') {
      this.executeAction('clear');
      targetKeyId = 'key-clear';
    } else if (e.key.toLowerCase() === 'h') {
      this.historyManager.open();
    } else if (e.key.toLowerCase() === 't') {
      this.themeToggleBtn.click();
    }

    if (targetKeyId) {
      const keyBtn = document.getElementById(targetKeyId);
      if (keyBtn) keyBtn.classList.add('key-pressed');
    }
  }

  handlePhysicalKeyboardUp(e) {
    document.querySelectorAll('.key-pressed').forEach(el => el.classList.remove('key-pressed'));
  }
}

/* ----------------------------------------------------------------------------
 * INITIALIZE APP ON DOM READY
 * ---------------------------------------------------------------------------- */
document.addEventListener('DOMContentLoaded', () => {
  window.calculatorApp = new UIController();
});
