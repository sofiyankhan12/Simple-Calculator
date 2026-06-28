(() => {
  const expressionEl = document.getElementById('expression');
  const displayEl = document.getElementById('display');
  const keys = Array.from(document.querySelectorAll('[data-digit], [data-op], [data-action], .key'));

  const state = {
    expression: '',
    display: '0',
    lastWasEquals: false,
  };

  const setDisplay = (value) => {
    state.display = value;
    displayEl.textContent = value;
  };

  const setExpression = (value) => {
    state.expression = value;
    expressionEl.textContent = value ? value : '\u00A0';
  };

  const isOperator = (t) => ['+', '-', '*', '/'].includes(t);

  const tokenize = (expr) => {
    // Convert unicode minus to normal minus
    const normalized = expr.replaceAll('−', '-').replaceAll('×', '*').replaceAll('÷', '/');
    // Keep numbers and operators and dot
    const tokens = [];
    let current = '';
    for (let i = 0; i < normalized.length; i++) {
      const ch = normalized[i];
      if (/[0-9.]/.test(ch)) {
        current += ch;
      } else if (isOperator(ch)) {
        if (current) tokens.push(current);
        tokens.push(ch);
        current = '';
      } else if (ch === ' ') {
        continue;
      } else {
        // unknown char, ignore
      }
    }
    if (current) tokens.push(current);
    return tokens;
  };

  const formatOperatorForUI = (op) => {
    if (op === '*') return '×';
    if (op === '/') return '÷';
    return op === '-' ? '−' : op;
  };

  const parseNumber = (s) => {
    // avoid parseFloat issues like '01' (fine)
    const n = Number(s);
    return Number.isFinite(n) ? n : NaN;
  };

  const safeEvaluate = (expr) => {
    // Basic + - * / with precedence
    const tokens = tokenize(expr);
    if (tokens.length === 0) return null;

    // Validate pattern: number (op number)*
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      if (i % 2 === 0) {
        if (t === '' || isOperator(t)) return null;
      } else {
        if (!isOperator(t)) return null;
      }
    }

    // Shunting-yard for 4 ops
    const output = [];
    const ops = [];
    const prec = { '+': 1, '-': 1, '*': 2, '/': 2 };

    for (const t of tokens) {
      if (!isOperator(t)) {
        output.push(t);
      } else {
        while (
          ops.length &&
          isOperator(ops[ops.length - 1]) &&
          prec[ops[ops.length - 1]] >= prec[t]
        ) {
          output.push(ops.pop());
        }
        ops.push(t);
      }
    }
    while (ops.length) output.push(ops.pop());

    // Evaluate RPN
    const stack = [];
    for (const t of output) {
      if (!isOperator(t)) {
        stack.push(parseNumber(t));
      } else {
        const b = stack.pop();
        const a = stack.pop();
        if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
        let r;
        switch (t) {
          case '+':
            r = a + b;
            break;
          case '-':
            r = a - b;
            break;
          case '*':
            r = a * b;
            break;
          case '/':
            r = b === 0 ? NaN : a / b;
            break;
          default:
            r = NaN;
        }
        if (!Number.isFinite(r)) return null;
        stack.push(r);
      }
    }

    if (stack.length !== 1) return null;
    const result = stack[0];
    // Keep reasonable precision
    const rounded = Math.round(result * 1e12) / 1e12;
    return rounded;
  };

  const appendDigit = (d) => {
    if (state.lastWasEquals) {
      // start new expression
      setExpression('');
      setDisplay('0');
      state.lastWasEquals = false;
    }

    // If expression is empty, start with digit; else append to last number.
    if (!state.expression) {
      setExpression(String(d));
      setDisplay(String(d));
      return;
    }

    const tokens = tokenize(state.expression);
    // Find last token (number)
    const last = tokens[tokens.length - 1];
    if (tokens.length === 1) {
      // single number
      const next = last + d;
      setExpression(next);
      setDisplay(next);
      return;
    }

    // If last token is number, append digit to it
    if (!isOperator(last)) {
      const next = last + d;
      // rebuild expression
      tokens[tokens.length - 1] = next;
      const rebuilt = tokens.join(' ');
      setExpression(rebuilt.replaceAll(' ', ''));
      setDisplay(next);
    } else {
      // last token is operator; start a new number
      setExpression(state.expression + d);
      setDisplay(d);
    }
  };

  const appendDot = () => {
    if (state.lastWasEquals) {
      setExpression('0');
      setDisplay('0');
      state.lastWasEquals = false;
    }

    if (!state.expression) {
      setExpression('0.');
      setDisplay('0.');
      return;
    }

    const tokens = tokenize(state.expression);
    const last = tokens[tokens.length - 1];
    if (!isOperator(last)) {
      if (last.includes('.')) return; // prevent second dot
      tokens[tokens.length - 1] = last + '.';
      const rebuilt = tokens.join(' ');
      setExpression(rebuilt.replaceAll(' ', ''));
      setDisplay(tokens[tokens.length - 1]);
    } else {
      // operator then dot -> start 0.
      setExpression(state.expression + '0.');
      setDisplay('0.');
    }
  };

  const appendOperator = (op) => {
    if (state.lastWasEquals) {
      state.lastWasEquals = false;
      // continue from displayed result
      setExpression(String(state.display));
    }

    const expr = state.expression;
    if (!expr) {
      // if starting with operator, ignore
      return;
    }

    const tokens = tokenize(expr);
    const last = tokens[tokens.length - 1];

    if (tokens.length === 1 && isOperator(last)) return;

    // If last token is operator, replace it
    if (isOperator(last)) {
      tokens[tokens.length - 1] = op;
      setExpression(tokens.join(' ').replaceAll(' ', ''));
      setExpression(state.expression.replace(/[+\-*/]+$/, formatOperatorForUI(op)).replace(/\s+/g, ''));
      return;
    }

    setExpression(expr + formatOperatorForUI(op));
  };

  const clearAll = () => {
    setExpression('');
    setDisplay('0');
    state.lastWasEquals = false;
  };

  const backspace = () => {
    if (state.lastWasEquals) return;
    if (!state.expression) return;

    const trimmed = state.expression.slice(0, -1);
    setExpression(trimmed);

    // update display based on last number
    const tokens = tokenize(trimmed);
    if (!tokens.length) {
      setDisplay('0');
      return;
    }
    const last = tokens[tokens.length - 1];
    setDisplay(isOperator(last) ? '0' : last);
  };

  const equals = () => {
    const expr = state.expression;
    if (!expr) return;

    // normalize UI operators to evaluation operators
    const normalized = expr.replaceAll('×', '*').replaceAll('÷', '/').replaceAll('−', '-');

    const result = safeEvaluate(normalized);
    if (result === null) {
      setDisplay('Error');
      setExpression('');
      state.lastWasEquals = true;
      return;
    }

    setDisplay(String(result));
    setExpression(String(result));
    state.lastWasEquals = true;
  };

  const getData = (btn) => {
    return {
      digit: btn.getAttribute('data-digit'),
      op: btn.getAttribute('data-op'),
      action: btn.getAttribute('data-action'),
    };
  };

  document.addEventListener('click', (e) => {
    const btn = e.target && e.target.closest && e.target.closest('button.key');
    if (!btn) return;

    const { digit, op, action } = getData(btn);

    if (digit != null) {
      appendDigit(digit);
      return;
    }
    if (action === 'dot') {
      appendDot();
      return;
    }
    if (action === 'clear') {
      clearAll();
      return;
    }
    if (action === 'backspace') {
      backspace();
      return;
    }
    if (action === 'equals') {
      equals();
      return;
    }
    if (op) {
      appendOperator(op);
      return;
    }
  });

  // Keyboard support
  document.addEventListener('keydown', (e) => {
    const key = e.key;
    if (key >= '0' && key <= '9') {
      appendDigit(key);
      return;
    }
    if (key === '.') {
      appendDot();
      return;
    }
    if (key === 'Backspace') {
      backspace();
      return;
    }
    if (key === 'Escape') {
      clearAll();
      return;
    }
    if (key === 'Enter' || key === '=') {
      equals();
      return;
    }
    if (key === '+' || key === '-' || key === '*' || key === '/') {
      appendOperator(key);
      return;
    }
  });

  // init
  setExpression('');
  setDisplay('0');
})();

