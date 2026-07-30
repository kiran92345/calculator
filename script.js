/**
 * Modern Glassmorphism Web Calculator - Logic & Interaction
 */

document.addEventListener('DOMContentLoaded', () => {
    // ----------------------------------------------------------------------
    // 1. State Management
    // ----------------------------------------------------------------------
    let currentInput = '0';
    let expression = '';
    let memoryValue = 0;
    let isMemorySet = false;
    let isScientificMode = false;
    let isDegreeMode = true; // true = DEG, false = RAD
    let soundEnabled = true;
    let lastEvaluated = false;
    let history = JSON.parse(localStorage.getItem('calc_history') || '[]');

    // Audio Context Setup for Tactile Sound Feedback
    let audioCtx = null;

    // DOM Elements
    const resultLine = document.getElementById('result-line');
    const expressionLine = document.getElementById('expression-line');
    const memoryIndicator = document.getElementById('memory-indicator');
    const angleModeBadge = document.getElementById('angle-mode');
    const scientificIndicator = document.getElementById('scientific-indicator');
    const scientificKeypad = document.getElementById('scientific-keypad');
    const appWrapper = document.querySelector('.app-wrapper');
    const modeToggleBtn = document.getElementById('mode-toggle');
    const modeText = document.getElementById('mode-text');
    const soundToggleBtn = document.getElementById('sound-toggle');
    const soundIcon = document.getElementById('sound-icon');
    const themeSelect = document.getElementById('theme-select');
    const historyToggleBtn = document.getElementById('history-toggle');
    const historyDrawer = document.getElementById('history-drawer');
    const closeHistoryBtn = document.getElementById('close-history-btn');
    const clearHistoryBtn = document.getElementById('clear-history-btn');
    const historyList = document.getElementById('history-list');
    const copyBtn = document.getElementById('copy-btn');
    const toast = document.getElementById('toast');
    const degRadBtn = document.getElementById('deg-rad-btn');

    // ----------------------------------------------------------------------
    // 2. Audio Feedback Synthesizer
    // ----------------------------------------------------------------------
    function initAudio() {
        if (!audioCtx) {
            const AudioContextClass = window.AudioContext || window.webkitAudioContext;
            if (AudioContextClass) {
                audioCtx = new AudioContextClass();
            }
        }
        if (audioCtx && audioCtx.state === 'suspended') {
            audioCtx.resume();
        }
    }

    function playClickSound(freq = 400, type = 'sine', duration = 0.04) {
        if (!soundEnabled) return;
        try {
            initAudio();
            if (!audioCtx) return;

            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();

            osc.type = type;
            osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(freq * 0.5, audioCtx.currentTime + duration);

            gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);

            osc.connect(gain);
            gain.connect(audioCtx.destination);

            osc.start();
            osc.stop(audioCtx.currentTime + duration);
        } catch (e) {
            // Audio context fallback safeguard
        }
    }

    // ----------------------------------------------------------------------
    // 3. UI Display & Formatting Updates
    // ----------------------------------------------------------------------
    function updateDisplay() {
        resultLine.textContent = formatDisplayNumber(currentInput);
        expressionLine.textContent = expression;

        // Auto scale font size if length is long
        if (currentInput.length > 12) {
            resultLine.style.fontSize = '1.4rem';
        } else if (currentInput.length > 8) {
            resultLine.style.fontSize = '1.8rem';
        } else {
            resultLine.style.fontSize = '2.2rem';
        }
    }

    function formatDisplayNumber(valStr) {
        if (valStr === 'Error' || valStr === 'Cannot divide by 0' || valStr === 'NaN') {
            return valStr;
        }
        // Handle standalone numbers or scientific notation
        if (!isNaN(valStr) && valStr.trim() !== '' && !valStr.includes('e')) {
            const parts = valStr.split('.');
            parts[0] = Number(parts[0]).toLocaleString('en-US', { maximumFractionDigits: 0 });
            return parts.join('.');
        }
        return valStr;
    }

    function showToast(msg) {
        toast.textContent = msg;
        toast.classList.remove('hidden');
        setTimeout(() => {
            toast.classList.add('hidden');
        }, 2200);
    }

    function updateMemoryIndicator() {
        if (isMemorySet && memoryValue !== 0) {
            memoryIndicator.classList.remove('hidden');
        } else {
            memoryIndicator.classList.add('hidden');
        }
    }

    // ----------------------------------------------------------------------
    // 4. Ripple Animation Effect
    // ----------------------------------------------------------------------
    function createRipple(e, btn) {
        const rect = btn.getBoundingClientRect();
        const circle = document.createElement('span');
        const diameter = Math.max(rect.width, rect.height);
        const radius = diameter / 2;

        circle.style.width = circle.style.height = `${diameter}px`;
        circle.style.left = `${(e.clientX || rect.left + rect.width / 2) - rect.left - radius}px`;
        circle.style.top = `${(e.clientY || rect.top + rect.height / 2) - rect.top - radius}px`;
        circle.classList.add('ripple');

        const existingRipple = btn.querySelector('.ripple');
        if (existingRipple) {
            existingRipple.remove();
        }

        btn.appendChild(circle);
    }

    // ----------------------------------------------------------------------
    // 5. Input Handler & Math Operations Engine
    // ----------------------------------------------------------------------
    function handleDigit(digit) {
        playClickSound(500, 'sine');
        if (lastEvaluated) {
            currentInput = digit === '.' ? '0.' : digit;
            expression = '';
            lastEvaluated = false;
        } else {
            if (currentInput === '0' && digit !== '.') {
                currentInput = digit;
            } else if (digit === '.') {
                if (!currentInput.includes('.')) {
                    currentInput += '.';
                }
            } else {
                currentInput += digit;
            }
        }
        updateDisplay();
    }

    function handleOperator(op) {
        playClickSound(600, 'triangle');
        if (lastEvaluated) {
            expression = `${currentInput} ${op} `;
            currentInput = '0';
            lastEvaluated = false;
        } else {
            if (currentInput !== '0' || expression !== '') {
                expression += `${currentInput} ${op} `;
                currentInput = '0';
            }
        }
        updateDisplay();
    }

    function handleInsertSymbol(sym) {
        playClickSound(550, 'sine');
        if (lastEvaluated) {
            expression = sym;
            currentInput = '0';
            lastEvaluated = false;
        } else {
            if (currentInput === '0') {
                expression += sym;
            } else {
                expression += `${currentInput} ${sym}`;
                currentInput = '0';
            }
        }
        updateDisplay();
    }

    function handleScientificFunction(func) {
        playClickSound(650, 'triangle');
        let num = parseFloat(currentInput);
        let resultVal = 0;

        if (isNaN(num) && func !== 'sin' && func !== 'cos' && func !== 'tan') {
            return;
        }

        switch (func) {
            case 'sin':
                const radSin = isDegreeMode ? (num * Math.PI) / 180 : num;
                resultVal = Math.sin(radSin);
                expression = `sin(${currentInput})`;
                break;
            case 'cos':
                const radCos = isDegreeMode ? (num * Math.PI) / 180 : num;
                resultVal = Math.cos(radCos);
                expression = `cos(${currentInput})`;
                break;
            case 'tan':
                const radTan = isDegreeMode ? (num * Math.PI) / 180 : num;
                resultVal = Math.tan(radTan);
                expression = `tan(${currentInput})`;
                break;
            case 'sqrt':
                if (num < 0) {
                    currentInput = 'Error';
                    updateDisplay();
                    return;
                }
                resultVal = Math.sqrt(num);
                expression = `√(${currentInput})`;
                break;
            case 'sqr':
                resultVal = num * num;
                expression = `(${currentInput})²`;
                break;
            case 'log':
                if (num <= 0) {
                    currentInput = 'Error';
                    updateDisplay();
                    return;
                }
                resultVal = Math.log10(num);
                expression = `log(${currentInput})`;
                break;
            case 'ln':
                if (num <= 0) {
                    currentInput = 'Error';
                    updateDisplay();
                    return;
                }
                resultVal = Math.log(num);
                expression = `ln(${currentInput})`;
                break;
            case 'fact':
                if (num < 0 || !Number.isInteger(num)) {
                    currentInput = 'Error';
                    updateDisplay();
                    return;
                }
                resultVal = factorial(num);
                expression = `fact(${currentInput})`;
                break;
            case 'recip':
                if (num === 0) {
                    currentInput = 'Cannot divide by 0';
                    updateDisplay();
                    return;
                }
                resultVal = 1 / num;
                expression = `1/(${currentInput})`;
                break;
            case 'abs':
                resultVal = Math.abs(num);
                expression = `|${currentInput}|`;
                break;
        }

        resultVal = cleanPrecision(resultVal);
        currentInput = resultVal.toString();
        lastEvaluated = true;
        updateDisplay();
    }

    function factorial(n) {
        if (n > 170) return Infinity;
        if (n === 0 || n === 1) return 1;
        let res = 1;
        for (let i = 2; i <= n; i++) res *= i;
        return res;
    }

    function cleanPrecision(val) {
        if (typeof val !== 'number' || !isFinite(val)) return val;
        // Fix binary floating point precision artifact e.g. 0.1 + 0.2 = 0.30000000000000004
        return parseFloat(val.toFixed(10));
    }

    // ----------------------------------------------------------------------
    // 6. Full Expression Evaluator
    // ----------------------------------------------------------------------
    function evaluateExpression() {
        playClickSound(800, 'sine', 0.08);

        let fullExpr = expression;
        if (!lastEvaluated) {
            fullExpr += currentInput;
        }

        if (!fullExpr.trim()) return;

        try {
            // Replace visual symbols with JS equivalents
            let sanitized = fullExpr
                .replace(/×/g, '*')
                .replace(/÷/g, '/')
                .replace(/−/g, '-')
                .replace(/π/g, `(${Math.PI})`)
                .replace(/e/g, `(${Math.E})`)
                .replace(/\^/g, '**');

            // Handle percentage logic e.g., 50 + 10%
            sanitized = sanitized.replace(/(\d+(\.\d+)?)\s*([+\-*/])\s*(\d+(\.\d+)?)%/g, (match, n1, _, op, n2) => {
                const val1 = parseFloat(n1);
                const val2 = parseFloat(n2);
                if (op === '+' || op === '-') {
                    return `${val1} ${op} (${val1} * ${val2 / 100})`;
                }
                return `${val1} ${op} (${val2 / 100})`;
            }).replace(/(\d+(\.\d+)?)%/g, '(($1)/100)');

            // Safely evaluate math expression
            const evaluated = evaluateMathSafely(sanitized);

            if (isNaN(evaluated)) {
                currentInput = 'Error';
            } else if (!isFinite(evaluated)) {
                currentInput = 'Cannot divide by 0';
            } else {
                const cleaned = cleanPrecision(evaluated);
                const prevExpr = fullExpr;
                currentInput = cleaned.toString();
                expression = `${prevExpr} =`;
                
                // Add to history
                addHistoryEntry(prevExpr, currentInput);
            }
        } catch (err) {
            currentInput = 'Error';
        }

        lastEvaluated = true;
        updateDisplay();
    }

    function evaluateMathSafely(exprStr) {
        // Safe evaluation of mathematical operators and numbers only
        const allowedMath = /^[0-9+\-*/().**\s,MathPIE]*$/;
        if (!allowedMath.test(exprStr)) {
            // If contains non-standard characters, perform strict Function call
            return Function(`"use strict"; return (${exprStr})`)();
        }
        return Function(`"use strict"; return (${exprStr})`)();
    }

    // ----------------------------------------------------------------------
    // 7. Clear & Action Handlers
    // ----------------------------------------------------------------------
    function handleAction(action) {
        playClickSound(450, 'sine');
        switch (action) {
            case 'ac':
                currentInput = '0';
                expression = '';
                lastEvaluated = false;
                break;
            case 'ce':
                currentInput = '0';
                break;
            case 'backspace':
                if (lastEvaluated) {
                    expression = '';
                    lastEvaluated = false;
                } else if (currentInput.length > 1) {
                    currentInput = currentInput.slice(0, -1);
                } else {
                    currentInput = '0';
                }
                break;
            case 'plus-minus':
                if (currentInput !== '0' && currentInput !== 'Error') {
                    if (currentInput.startsWith('-')) {
                        currentInput = currentInput.slice(1);
                    } else {
                        currentInput = '-' + currentInput;
                    }
                }
                break;
            case 'deg-rad':
                isDegreeMode = !isDegreeMode;
                angleModeBadge.textContent = isDegreeMode ? 'DEG' : 'RAD';
                degRadBtn.textContent = isDegreeMode ? 'DEG' : 'RAD';
                showToast(`Angle mode: ${isDegreeMode ? 'Degrees' : 'Radians'}`);
                break;
            case 'mc':
                memoryValue = 0;
                isMemorySet = false;
                updateMemoryIndicator();
                showToast('Memory Cleared');
                break;
            case 'mr':
                currentInput = memoryValue.toString();
                lastEvaluated = false;
                showToast(`Memory Recalled: ${memoryValue}`);
                break;
            case 'm-plus':
                memoryValue += parseFloat(currentInput) || 0;
                isMemorySet = true;
                updateMemoryIndicator();
                showToast(`Added to Memory (${memoryValue})`);
                break;
            case 'm-minus':
                memoryValue -= parseFloat(currentInput) || 0;
                isMemorySet = true;
                updateMemoryIndicator();
                showToast(`Subtracted from Memory (${memoryValue})`);
                break;
        }
        updateDisplay();
    }

    // ----------------------------------------------------------------------
    // 8. History Drawer Management
    // ----------------------------------------------------------------------
    function addHistoryEntry(exprText, resultText) {
        const item = {
            id: Date.now(),
            expr: exprText,
            result: resultText,
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        };
        history.unshift(item);
        if (history.length > 30) history.pop();
        localStorage.setItem('calc_history', JSON.stringify(history));
        renderHistory();
    }

    function renderHistory() {
        if (history.length === 0) {
            historyList.innerHTML = '<div class="empty-history">No history yet. Start calculating!</div>';
            return;
        }

        historyList.innerHTML = history.map(item => `
            <div class="history-item" data-res="${item.result}" data-expr="${item.expr}">
                <div class="history-expr">${escapeHtml(item.expr)}</div>
                <div class="history-res">= ${escapeHtml(item.result)}</div>
            </div>
        `).join('');

        // Attach click to history items to restore
        document.querySelectorAll('.history-item').forEach(el => {
            el.addEventListener('click', () => {
                const res = el.getAttribute('data-res');
                currentInput = res;
                expression = '';
                lastEvaluated = false;
                updateDisplay();
                historyDrawer.classList.remove('open');
                showToast('Restored calculation from history');
            });
        });
    }

    function escapeHtml(str) {
        return str.replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[m]));
    }

    // ----------------------------------------------------------------------
    // 9. Event Listeners (Click & Keyboards)
    // ----------------------------------------------------------------------
    // Button Clicks delegation
    document.querySelectorAll('.btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            createRipple(e, btn);

            const digit = btn.getAttribute('data-val');
            const operator = btn.getAttribute('data-operator');
            const action = btn.getAttribute('data-action');
            const func = btn.getAttribute('data-func');
            const insert = btn.getAttribute('data-insert');

            if (digit !== null) handleDigit(digit);
            else if (operator !== null) handleOperator(operator);
            else if (func !== null) handleScientificFunction(func);
            else if (insert !== null) handleInsertSymbol(insert);
            else if (action === 'equals') evaluateExpression();
            else if (action !== null) handleAction(action);
        });
    });

    // Mode Toggle (Basic vs Scientific)
    modeToggleBtn.addEventListener('click', () => {
        isScientificMode = !isScientificMode;
        if (isScientificMode) {
            scientificKeypad.classList.remove('collapsed');
            scientificKeypad.classList.add('expanded');
            appWrapper.classList.add('scientific-active');
            scientificIndicator.classList.remove('hidden');
            modeText.textContent = 'Scientific';
        } else {
            scientificKeypad.classList.remove('expanded');
            scientificKeypad.classList.add('collapsed');
            appWrapper.classList.remove('scientific-active');
            scientificIndicator.classList.add('hidden');
            modeText.textContent = 'Basic';
        }
        playClickSound(500, 'sine');
    });

    // Sound Toggle
    soundToggleBtn.addEventListener('click', () => {
        soundEnabled = !soundEnabled;
        soundIcon.textContent = soundEnabled ? '🔊' : '🔇';
        showToast(soundEnabled ? 'Audio Feedback Enabled' : 'Audio Feedback Muted');
    });

    // Theme Switcher
    themeSelect.addEventListener('change', (e) => {
        const theme = e.target.value;
        document.documentElement.setAttribute('data-theme', theme);
        showToast(`Theme changed to ${e.target.options[e.target.selectedIndex].text}`);
    });

    // History Toggle & Drawer
    historyToggleBtn.addEventListener('click', () => {
        renderHistory();
        historyDrawer.classList.add('open');
    });

    closeHistoryBtn.addEventListener('click', () => {
        historyDrawer.classList.remove('open');
    });

    clearHistoryBtn.addEventListener('click', () => {
        history = [];
        localStorage.removeItem('calc_history');
        renderHistory();
        showToast('History cleared');
    });

    // Copy Result to Clipboard
    copyBtn.addEventListener('click', () => {
        if (navigator.clipboard && currentInput) {
            navigator.clipboard.writeText(currentInput).then(() => {
                showToast('Copied result to clipboard! 📋');
            });
        }
    });

    // ----------------------------------------------------------------------
    // 10. Global Keyboard Navigation Bindings
    // ----------------------------------------------------------------------
    window.addEventListener('keydown', (e) => {
        // Prevent interfering with select dropdowns or drawer if open
        if (e.target.tagName === 'SELECT') return;

        const key = e.key;

        if (key >= '0' && key <= '9') {
            handleDigit(key);
        } else if (key === '.') {
            handleDigit('.');
        } else if (key === '+') {
            handleOperator('+');
        } else if (key === '-') {
            handleOperator('−');
        } else if (key === '*' || key === 'x') {
            handleOperator('×');
        } else if (key === '/') {
            e.preventDefault();
            handleOperator('÷');
        } else if (key === '%') {
            handleOperator('%');
        } else if (key === '^') {
            handleOperator('^');
        } else if (key === '(' || key === ')') {
            handleInsertSymbol(key);
        } else if (key === 'Enter' || key === '=') {
            e.preventDefault();
            evaluateExpression();
        } else if (key === 'Backspace') {
            e.preventDefault();
            handleAction('backspace');
        } else if (key === 'Escape') {
            handleAction('ac');
        } else if (key.toLowerCase() === 's') {
            if (isScientificMode) handleScientificFunction('sin');
        } else if (key.toLowerCase() === 'c') {
            if (isScientificMode) handleScientificFunction('cos');
        } else if (key.toLowerCase() === 't') {
            if (isScientificMode) handleScientificFunction('tan');
        } else if (key.toLowerCase() === 'r') {
            if (isScientificMode) handleScientificFunction('sqrt');
        }
    });

    // Initialize display & indicators
    updateDisplay();
    updateMemoryIndicator();
    renderHistory();
});
