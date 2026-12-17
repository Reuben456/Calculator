'use strict';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const bridge = window.Android;

function haptic() {
  try { bridge ? bridge.tap() : navigator.vibrate && navigator.vibrate(5); } catch (e) {}
}

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 1400);
}

function copyText(text) {
  try {
    if (bridge) bridge.copy(text);
    else navigator.clipboard.writeText(text);
    toast('Copied ' + text);
  } catch (e) {}
}

/* ------------------------------------------------------------------ state */

const KEY = 'calc.v1';
const S = Object.assign(
  { view: 'calc', sci: false, rad: false, mem: 0, hist: [], cat: 'length', unitSel: {}, ccy: null },
  (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } })()
);
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
}

/* ------------------------------------------------------------- formatting */

const group = int => int.replace(/\B(?=(\d{3})+(?!\d))/g, ',');

// Human-friendly number: grouped digits, `sig` significant figures, and
// e-notation only for very large / very small magnitudes.
function fmt(v, sig = 12) {
  if (!isFinite(v)) return 'Error';
  if (v === 0) return '0';
  const a = Math.abs(v);
  let s;
  if (a >= 1e15 || a < 1e-9) {
    const [m, e] = v.toExponential(sig - 3).split('e');
    s = m.replace(/\.?0+$/, '') + 'e' + parseInt(e, 10);
    return s.replace('-', '−');
  }
  const digits = Math.max(0, sig - 1 - Math.floor(Math.log10(a)));
  s = v.toFixed(Math.min(digits, 20));
  if (s.includes('.')) s = s.replace(/\.?0+$/, '');
  if (s === '-0' || s === '0') return '0';
  const neg = s[0] === '-';
  if (neg) s = s.slice(1);
  const [i, d] = s.split('.');
  return (neg ? '−' : '') + group(i) + (d ? '.' + d : '');
}

// Formats a number exactly as the user is typing it (keeps "12." and "0.50").
function fmtTyped(s) {
  if (/e/i.test(s)) return fmt(parseFloat(s));
  const neg = s[0] === '-';
  if (neg) s = s.slice(1);
  const [i, d] = s.split('.');
  return (neg ? '−' : '') + group(i) + (d !== undefined ? '.' + d : '');
}

const plain = s => s.replace(/,/g, '').replace(/−/g, '-');
const numStr = v => String(parseFloat(v.toPrecision(15)));

/* -------------------------------------------------------------- the engine */

// Tokens: num {v:'12.5'}, op {v:'+'}, fn {v:'sin'} (opens a paren), lp, rp,
// post {v:'sq'|'cube'|'fact'|'pct'}, const {v:'pi'|'e'}.
const OPL = { '+': '+', '-': '−', '*': '×', '/': '÷', '^': '^', ypow: 'yˣ', yroot: 'ʸ√', logy: 'logᵧ', E: 'E' };
const FNL = {
  sin: 'sin', cos: 'cos', tan: 'tan', asin: 'sin⁻¹', acos: 'cos⁻¹', atan: 'tan⁻¹',
  sinh: 'sinh', cosh: 'cosh', tanh: 'tanh', asinh: 'sinh⁻¹', acosh: 'cosh⁻¹', atanh: 'tanh⁻¹',
  ln: 'ln', log10: 'log', log2: 'log₂', sqrt: '√', cbrt: '∛', exp: 'e^', p10: '10^', p2: '2^', inv: '1/', neg: '−',
};
const POSTL = { sq: '²', cube: '³', fact: '!', pct: '%' };
const CONSTL = { pi: 'π', e: 'e' };
const POW_OPS = ['^', 'ypow', 'yroot', 'logy', 'E'];

const toRad = x => (S.rad ? x : (x * Math.PI) / 180);
const fromRad = x => (S.rad ? x : (x * 180) / Math.PI);
const clean = r => (Math.abs(r) < 1e-15 ? 0 : r);

const FN = {
  sin: x => clean(Math.sin(toRad(x))),
  cos: x => clean(Math.cos(toRad(x))),
  tan: x => (!S.rad && Math.abs(x % 180) === 90 ? NaN : clean(Math.tan(toRad(x)))),
  asin: x => fromRad(Math.asin(x)),
  acos: x => fromRad(Math.acos(x)),
  atan: x => fromRad(Math.atan(x)),
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
  asinh: Math.asinh, acosh: Math.acosh, atanh: Math.atanh,
  ln: Math.log, log10: Math.log10, log2: Math.log2,
  sqrt: Math.sqrt, cbrt: Math.cbrt,
  exp: Math.exp, p10: x => 10 ** x, p2: x => 2 ** x,
  inv: x => 1 / x, neg: x => -x,
};

function root(a, n) {
  if (a < 0 && Number.isInteger(n) && n % 2) return -(Math.abs(a) ** (1 / n));
  return a ** (1 / n);
}
const BIN = {
  '^': (a, b) => (a < 0 && !Number.isInteger(b) && Number.isInteger(1 / b) ? root(a, 1 / b) : a ** b),
  ypow: (a, b) => b ** a,
  yroot: (a, b) => root(a, b),
  logy: (a, b) => Math.log(a) / Math.log(b),
  E: (a, b) => a * 10 ** b,
};

function gamma(z) {
  if (z < 0.5) return Math.PI / (Math.sin(Math.PI * z) * gamma(1 - z));
  z -= 1;
  const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
    -176.61503916999185, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  let x = c[0];
  for (let i = 1; i < 9; i++) x += c[i] / (z + i);
  const t = z + 7.5;
  return Math.sqrt(2 * Math.PI) * t ** (z + 0.5) * Math.exp(-t) * x;
}
function fact(n) {
  if (Number.isInteger(n)) {
    if (n < 0) return NaN;
    if (n > 170) return Infinity;
    let r = 1;
    for (let i = 2; i <= n; i++) r *= i;
    return r;
  }
  return gamma(n + 1);
}

// Recursive-descent evaluator with precedence, implicit multiplication,
// auto-closed parentheses and Apple-style percentages (50 + 10% = 55).
function evaluate(tk) {
  let i = 0;
  const peek = () => tk[i];
  const startsOperand = t => t && (t.t === 'num' || t.t === 'const' || t.t === 'fn' || t.t === 'lp');

  function add() {
    let v = mul().v;
    while (peek() && peek().t === 'op' && (peek().v === '+' || peek().v === '-')) {
      const op = tk[i++].v;
      const r = mul();
      const rv = r.pct ? v * r.v : r.v;
      v = op === '+' ? v + rv : v - rv;
    }
    return v;
  }
  function mul() {
    let { v, pct } = unary();
    for (;;) {
      const t = peek();
      if (t && t.t === 'op' && (t.v === '*' || t.v === '/')) {
        i++;
        const r = unary().v;
        v = t.v === '*' ? v * r : v / r;
      } else if (startsOperand(t)) {
        v *= unary().v;
      } else break;
      pct = false;
    }
    return { v, pct };
  }
  function unary() {
    const t = peek();
    if (t && t.t === 'num' && t.v === '-') {
      i++;
      const r = unary();
      return { v: -r.v, pct: r.pct };
    }
    return power();
  }
  function power() {
    const l = postfix();
    const t = peek();
    if (t && t.t === 'op' && POW_OPS.includes(t.v)) {
      i++;
      return { v: BIN[t.v](l.v, unary().v), pct: false };
    }
    return l;
  }
  function postfix() {
    let v = primary();
    let pct = false;
    while (peek() && peek().t === 'post') {
      const p = tk[i++].v;
      pct = p === 'pct';
      if (p === 'sq') v = v * v;
      else if (p === 'cube') v = v * v * v;
      else if (p === 'fact') v = fact(v);
      else v = v / 100;
    }
    return { v, pct };
  }
  function primary() {
    const t = tk[i++];
    if (!t) throw new Error('incomplete');
    if (t.t === 'num') {
      const v = parseFloat(t.v);
      if (isNaN(v)) throw new Error('bad number');
      return v;
    }
    if (t.t === 'const') return t.v === 'pi' ? Math.PI : Math.E;
    if (t.t === 'fn' || t.t === 'lp') {
      const v = add();
      if (peek() && peek().t === 'rp') i++;
      return t.t === 'fn' ? FN[t.v](v) : v;
    }
    throw new Error('unexpected');
  }

  if (!tk.length) throw new Error('empty');
  const v = add();
  if (i < tk.length) throw new Error('trailing');
  return v;
}

/* --------------------------------------------------------- calculator input */

let tokens = [];
let justEval = false;
let errored = false;
let lastExpr = '';
let second = false;

const last = () => tokens[tokens.length - 1];
const isOperand = t => t && ((t.t === 'num' && t.v !== '-') || t.t === 'const' || t.t === 'rp' || t.t === 'post');
const openCount = (tk = tokens) =>
  tk.reduce((n, t) => n + (t.t === 'lp' || t.t === 'fn' ? 1 : t.t === 'rp' ? -1 : 0), 0);

// Start a new expression if the last action was "=".
function fresh() {
  if (justEval) { tokens = []; justEval = false; errored = false; }
}
// Continue from the last result (e.g. "= then +").
function cont() {
  if (justEval) { justEval = false; if (errored) { tokens = []; errored = false; } }
}

// Index where the operand ending at the last token begins (for wrapping it in a function).
function operandStart() {
  let j = tokens.length - 1;
  while (j >= 0 && tokens[j].t === 'post') j--;
  if (j >= 0 && tokens[j].t === 'rp') {
    let depth = 0;
    for (; j >= 0; j--) {
      const t = tokens[j];
      if (t.t === 'rp') depth++;
      else if (t.t === 'lp' || t.t === 'fn') { if (--depth === 0) break; }
    }
  }
  return Math.max(j, 0);
}

function inputDigit(d) {
  fresh();
  const t = last();
  if (t && t.t === 'num') {
    if (/e/.test(t.v)) return;
    if (t.v.replace(/\D/g, '').length >= 15) return;
    if (t.v === '0') t.v = d;
    else if (t.v === '-0') t.v = '-' + d;
    else t.v += d;
  } else tokens.push({ t: 'num', v: d });
}

function inputDot() {
  fresh();
  const t = last();
  if (t && t.t === 'num') {
    if (t.v.includes('.') || /e/.test(t.v)) return;
    t.v += t.v === '-' ? '0.' : '.';
  } else tokens.push({ t: 'num', v: '0.' });
}

function inputOp(op) {
  cont();
  const t = last();
  if (!t) tokens.push({ t: 'num', v: '0' });
  else if (t.t === 'op') {
    if (op === '-' && t.v !== '+' && t.v !== '-') tokens.push({ t: 'num', v: '-' });
    else t.v = op;
    return;
  } else if (t.t === 'num' && t.v === '-') {
    if (op !== '-') tokens.pop();
    return;
  } else if (t.t === 'lp' || t.t === 'fn') {
    if (op === '-') tokens.push({ t: 'num', v: '-' });
    return;
  }
  tokens.push({ t: 'op', v: op });
}

function inputPost(p) {
  cont();
  if (isOperand(last())) tokens.push({ t: 'post', v: p });
}

// Wraps the last operand in fn(...), reusing its parentheses when it is a bare (group).
function wrapLast(fn) {
  const s = operandStart();
  if (tokens[s].t === 'lp' && last().t === 'rp') tokens[s] = { t: 'fn', v: fn };
  else {
    tokens.splice(s, 0, { t: 'fn', v: fn });
    tokens.push({ t: 'rp' });
  }
}

function inputFn(fn) {
  cont();
  if (isOperand(last())) wrapLast(fn);
  else tokens.push({ t: 'fn', v: fn });
}

function inputConst(c) {
  fresh();
  tokens.push({ t: 'const', v: c });
}

function inputValue(v) {
  fresh();
  const s = numStr(v);
  const t = last();
  if (t && t.t === 'num') t.v = t.v === '-' ? (s[0] === '-' ? s.slice(1) : '-' + s) : s;
  else tokens.push({ t: 'num', v: s });
}

function toggleSign(v) {
  return v[0] === '-' ? v.slice(1) : '-' + v;
}

function inputNeg() {
  if (errored) return;
  if (justEval) {
    const t = last();
    if (t) t.v = toggleSign(t.v);
    return;
  }
  const t = last();
  if (!t || t.t === 'op' || t.t === 'lp' || t.t === 'fn') tokens.push({ t: 'num', v: '-0' });
  else if (t.t === 'num') {
    t.v = toggleSign(t.v);
    if (t.v === '') tokens.pop();
  } else {
    const s = operandStart();
    const before = tokens[s - 1];
    if (before && before.t === 'num' && before.v === '-') tokens.splice(s - 1, 1);
    else if (tokens[s].t === 'fn' && tokens[s].v === 'neg') tokens[s] = { t: 'lp' };
    else if (!isOperand(before)) tokens.splice(s, 0, { t: 'num', v: '-' });
    else wrapLast('neg');
  }
}

function inputParen(open) {
  if (open) { fresh(); tokens.push({ t: 'lp' }); }
  else if (!justEval && openCount() > 0 && isOperand(last())) tokens.push({ t: 'rp' });
}

function backspace() {
  if (justEval || !tokens.length) return clearAll();
  const t = last();
  if (t.t === 'num' && !/e/.test(t.v) && t.v.length > 1) t.v = t.v.slice(0, -1);
  else tokens.pop();
}

function clearAll() {
  tokens = [];
  justEval = false;
  errored = false;
  lastExpr = '';
}

// Drops trailing operators / open functions so "5 + " evaluates as 5.
function trimmed() {
  const tk = tokens.slice();
  for (;;) {
    const t = tk[tk.length - 1];
    if (t && (t.t === 'op' || t.t === 'fn' || t.t === 'lp' || (t.t === 'num' && t.v === '-'))) tk.pop();
    else break;
  }
  return tk;
}

function tryEval(tk) {
  try { return evaluate(tk); } catch (e) { return NaN; }
}

function currentValue() {
  if (errored) return NaN;
  const tk = trimmed();
  return tk.length ? tryEval(tk) : 0;
}

function equals() {
  if (justEval) return;
  const tk = trimmed();
  if (!tk.length) return;
  const expr = labelOf(tk) + ')'.repeat(Math.max(0, openCount(tk)));
  const v = tryEval(tk);
  lastExpr = expr;
  justEval = true;
  if (!isFinite(v)) {
    errored = true;
    tokens = [];
    return;
  }
  if (tk.length > 1) {
    S.hist.unshift({ e: expr, r: v });
    S.hist.length = Math.min(S.hist.length, 100);
    save();
  }
  tokens = [{ t: 'num', v: numStr(v) }];
  const m = $('#mainLine');
  m.animate([{ opacity: 0.3, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 180, easing: 'ease-out' });
}

function labelOf(tk) {
  let s = '';
  for (const t of tk) {
    if (t.t === 'num') s += fmtTyped(t.v);
    else if (t.t === 'op') s += OPL[t.v];
    else if (t.t === 'fn') s += FNL[t.v] + '(';
    else if (t.t === 'lp') s += '(';
    else if (t.t === 'rp') s += ')';
    else if (t.t === 'post') s += POSTL[t.v];
    else s += CONSTL[t.v];
  }
  return s;
}

/* ------------------------------------------------------- calculator render */

const ICON_BACK = '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"><path d="M13 9h16a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H13l-9-9z"/><path d="m17 14 8 8M25 14l-8 8"/></svg>';
const ICON_CALC = '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="5" width="20" height="26" rx="4"/><path d="M12 10h12"/><circle cx="13" cy="17" r=".6" fill="currentColor"/><circle cx="18" cy="17" r=".6" fill="currentColor"/><circle cx="23" cy="17" r=".6" fill="currentColor"/><circle cx="13" cy="22" r=".6" fill="currentColor"/><circle cx="18" cy="22" r=".6" fill="currentColor"/><circle cx="23" cy="22" r=".6" fill="currentColor"/><circle cx="13" cy="27" r=".6" fill="currentColor"/><circle cx="18" cy="27" r=".6" fill="currentColor"/><circle cx="23" cy="27" r=".6" fill="currentColor"/></svg>';
const ICON_SCI = '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 19h3l4 9 6-20h11"/><path d="m22 15 7 8M29 15l-7 8"/></svg>';

function renderCalc() {
  const main = $('#mainLine');
  main.classList.toggle('err', errored);
  if (errored) main.textContent = 'Error';
  else if (justEval) main.textContent = fmt(parseFloat(last().v));
  else if (!tokens.length) main.textContent = '0';
  else {
    const ghost = openCount();
    main.innerHTML = labelOf(tokens) + (ghost > 0 ? '<span class="ghost">' + ')'.repeat(ghost) + '</span>' : '');
  }

  $('#topLine').textContent = justEval ? lastExpr : '';

  const pv = $('#preview');
  let show = false;
  if (!justEval && tokens.length > 1) {
    const v = tryEval(trimmed());
    if (isFinite(v)) { pv.textContent = '= ' + fmt(v); show = true; }
  }
  pv.classList.toggle('on', show);

  const typing = tokens.length && !justEval;
  $('#clearKey').innerHTML = typing ? ICON_BACK : 'AC';
  $('#clearKey').setAttribute('aria-label', typing ? 'Delete' : 'All clear');

  const t = last();
  const selOp = !justEval && t && t.t === 'op' ? t.v : null;
  $$('.k.op').forEach(b => b.classList.toggle('sel', b.dataset.k === selOp));

  $('#radBadge').classList.toggle('on', S.rad);
  $('#memBadge').classList.toggle('on', S.mem !== 0);
  $('#mrKey').classList.toggle('mem-on', S.mem !== 0);
  $('#radKey').textContent = S.rad ? 'Deg' : 'Rad';
  $('#key2nd').classList.toggle('on', second);
  $$('.s[data-k2]').forEach(b => {
    if (!b.dataset.l1) b.dataset.l1 = b.innerHTML;
    b.innerHTML = second ? b.dataset.l2 : b.dataset.l1;
  });

  $('#keys').classList.toggle('sci-mode', S.sci);
  $('#modeKey').innerHTML = S.sci ? ICON_CALC : ICON_SCI;
  $('#modeKey').setAttribute('aria-label', S.sci ? 'Basic mode' : 'Scientific mode');

  fitMain();
}

function fitMain() {
  const el = $('#mainLine');
  const room = $('#display').clientHeight - $('.disp-top').offsetHeight - $('#preview').offsetHeight - 8;
  const max = Math.max(30, Math.min(S.sci ? 64 : 92, room / 1.1));
  el.classList.remove('wrap');
  let size = max;
  el.style.fontSize = size + 'px';
  while (el.scrollWidth > el.clientWidth && size > 28) {
    size -= 2;
    el.style.fontSize = size + 'px';
  }
  if (el.scrollWidth > el.clientWidth) {
    el.classList.add('wrap');
    el.scrollTop = el.scrollHeight;
  }
}

function calcKey(k) {
  const target = second && $(`.s[data-k="${k}"]`)?.dataset.k2;
  if (target) k = target;

  if (/^\d$/.test(k)) inputDigit(k);
  else if (k === '.') inputDot();
  else if (['+', '-', '*', '/', 'pow', 'ypow', 'yroot', 'logy', 'EE'].includes(k))
    inputOp({ pow: '^', EE: 'E' }[k] || k);
  else if (k === '=') equals();
  else if (k === 'back') backspace();
  else if (k === 'neg') inputNeg();
  else if (['pct', 'sq', 'cube', 'fact'].includes(k)) inputPost(k);
  else if (k in FN) inputFn(k);
  else if (k === 'lp' || k === 'rp') inputParen(k === 'lp');
  else if (k === 'pi' || k === 'e') inputConst(k);
  else if (k === 'rand') inputValue(Math.random());
  else if (k === 'mc') S.mem = 0;
  else if (k === 'm+' || k === 'm-') {
    const v = currentValue();
    if (isFinite(v)) S.mem += k === 'm+' ? v : -v;
    toast('Memory ' + fmt(S.mem));
  } else if (k === 'mr') inputValue(S.mem);
  else if (k === '2nd') second = !second;
  else if (k === 'rad') S.rad = !S.rad;
  else if (k === 'mode') {
    S.sci = !S.sci;
    second = false;
    requestAnimationFrame(() => setTimeout(fitMain, 320));
  }

  // 2nd is a one-shot modifier, like on iOS.
  if (second && k !== '2nd' && $(`.s[data-k2="${k}"]`)) second = false;
  if (['mc', 'm+', 'm-', 'rad', 'mode'].includes(k)) save();
  renderCalc();
}

/* --------------------------------------------------------- press handling */

function bindKeys(root, onKey, longPress) {
  root.addEventListener('pointerdown', e => {
    const b = e.target.closest('button[data-k]');
    if (!b || !root.contains(b) || b.classList.contains('dis')) return;
    e.preventDefault();
    b.classList.add('pressed');
    haptic();
    onKey(b.dataset.k, b);
    let lp = null;
    if (longPress && longPress[b.dataset.k]) {
      lp = setTimeout(() => { haptic(); longPress[b.dataset.k](); }, 500);
    }
    const up = () => {
      b.classList.remove('pressed');
      clearTimeout(lp);
      b.removeEventListener('pointerup', up);
      b.removeEventListener('pointercancel', up);
      b.removeEventListener('pointerleave', up);
    };
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    b.addEventListener('pointerleave', up);
  });
}

// Wrap labels so superscripts stay inline inside the grid-centred keys.
$$('.s').forEach(b => {
  b.innerHTML = `<span>${b.innerHTML}</span>`;
  if (b.dataset.l2) b.dataset.l2 = `<span>${b.dataset.l2}</span>`;
});

bindKeys($('#keys'), calcKey, { back: () => { clearAll(); renderCalc(); } });

// Display: swipe sideways to delete a digit, long-press to copy.
(() => {
  const d = $('#display');
  let x0, y0, timer, moved;
  d.addEventListener('touchstart', e => {
    const p = e.touches[0];
    x0 = p.clientX; y0 = p.clientY; moved = false;
    timer = setTimeout(() => {
      const v = currentValue();
      if (isFinite(v)) { haptic(); copyText(plain(fmt(v, 15))); }
    }, 550);
  }, { passive: true });
  d.addEventListener('touchmove', e => {
    const p = e.touches[0];
    if (Math.abs(p.clientX - x0) > 10 || Math.abs(p.clientY - y0) > 10) { moved = true; clearTimeout(timer); }
  }, { passive: true });
  d.addEventListener('touchend', e => {
    clearTimeout(timer);
    const p = e.changedTouches[0];
    if (moved && Math.abs(p.clientX - x0) > 40 && Math.abs(p.clientY - y0) < 40 && tokens.length && !justEval) {
      haptic();
      backspace();
      renderCalc();
    }
  });
})();

/* -------------------------------------------------------------- converters */

const CHEV = '<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';
const SWAP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4"/></svg>';
const REFRESH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.6-6.4L21 8"/><path d="M21 3v5h-5"/></svg>';

// One converter screen (two cards + keypad), shared by Units and Currency.
function makeConverter(view, cfg) {
  view.innerHTML = `
    <div class="conv">
      ${cfg.chips ? '<div class="chips"></div>' : ''}
      <div class="cards">
        ${[0, 1].map(i => `
          <div class="card" data-i="${i}">
            <div class="card-head">
              <button class="unit-btn"><span class="flag"></span><span class="nm"></span>${CHEV}</button>
              <span class="sym"></span>
            </div>
            <div class="amount"></div>
          </div>`).join('')}
        <button class="swap" aria-label="Swap">${SWAP}</button>
      </div>
      <div class="info"></div>
      <div class="pad">
        <button class="p" data-k="7">7</button><button class="p" data-k="8">8</button><button class="p" data-k="9">9</button>
        <button class="p fn" data-k="back" aria-label="Delete">${ICON_BACK}</button>
        <button class="p" data-k="4">4</button><button class="p" data-k="5">5</button><button class="p" data-k="6">6</button>
        <button class="p fn" data-k="ac">AC</button>
        <button class="p" data-k="1">1</button><button class="p" data-k="2">2</button><button class="p" data-k="3">3</button>
        ${cfg.neg ? '<button class="p fn" data-k="neg">±</button>' : '<button class="p fn" data-k="00">00</button>'}
        <button class="p wide" data-k="0">0</button><button class="p" data-k=".">.</button>
        <button class="p op" data-k="swap" aria-label="Swap">${SWAP}</button>
      </div>
    </div>`;

  const st = { input: '1', active: 0, fresh: true };
  const cards = [...view.querySelectorAll('.card')];
  const swapBtn = view.querySelector('.swap');

  function values() {
    const a = parseFloat(st.input) || 0;
    const [f, t] = cfg.pair();
    const b = st.active === 0 ? cfg.convert(a, f, t) : cfg.convert(a, t, f);
    return st.active === 0 ? [a, b] : [b, a];
  }

  function render() {
    const pair = cfg.pair();
    const vals = values();
    cards.forEach((c, i) => {
      const u = cfg.describe(pair[i]);
      c.classList.toggle('active', i === st.active);
      c.querySelector('.flag').textContent = u.flag || '';
      c.querySelector('.flag').style.display = u.flag ? '' : 'none';
      c.querySelector('.nm').textContent = u.name;
      c.querySelector('.sym').textContent = u.sym;
      const amt = c.querySelector('.amount');
      amt.textContent = i === st.active ? fmtTyped(st.input) : cfg.format(vals[i]);
      fitAmount(amt);
    });
    view.querySelector('.info').innerHTML = cfg.info();
    if (cfg.chips) cfg.renderChips(view.querySelector('.chips'));
  }

  function swap() {
    cfg.swap();
    swapBtn.classList.toggle('spin');
    render();
  }

  function key(k) {
    if (/^\d$/.test(k) || k === '00') {
      if (st.fresh) { st.input = k === '00' ? '0' : k; st.fresh = false; }
      else if (st.input === '0' || st.input === '-0') st.input = st.input.replace('0', k === '00' ? '0' : k);
      else if (st.input.replace(/\D/g, '').length < 15) st.input += k;
    } else if (k === '.') {
      if (st.fresh) { st.input = '0.'; st.fresh = false; }
      else if (!st.input.includes('.')) st.input += '.';
    } else if (k === 'back') {
      st.input = st.fresh ? '0' : st.input.slice(0, -1);
      if (st.input === '' || st.input === '-') st.input = '0';
      st.fresh = false;
    } else if (k === 'ac') {
      st.input = '0';
      st.fresh = false;
    } else if (k === 'neg') {
      st.input = toggleSign(st.input);
      st.fresh = false;
    } else if (k === 'swap') return swap();
    render();
  }

  bindKeys(view.querySelector('.pad'), key);
  swapBtn.addEventListener('click', () => { haptic(); swap(); });

  cards.forEach((c, i) => {
    c.querySelector('.unit-btn').addEventListener('click', e => {
      e.stopPropagation();
      cfg.pick(i, render);
    });
    c.addEventListener('click', () => {
      if (st.active === i) return;
      const v = values()[i];
      st.input = isFinite(v) ? plain(cfg.format(v)) : '0';
      st.active = i;
      st.fresh = true;
      haptic();
      render();
    });
    c.addEventListener('contextmenu', () => copyText(plain(c.querySelector('.amount').textContent)));
  });

  return { render, key, st };
}

function fitAmount(el) {
  let size = window.innerHeight < 640 ? 36 : 44;
  el.style.fontSize = size + 'px';
  while (el.scrollWidth > el.clientWidth && size > 20) {
    size -= 2;
    el.style.fontSize = size + 'px';
  }
}

/* ------------------------------------------------------------------ units */

const catOf = id => UNIT_CATS.find(c => c.id === id) || UNIT_CATS[0];
const unitOf = (cat, id) => cat.units.find(u => u.id === id) || cat.units[0];
function unitPair() {
  const cat = catOf(S.cat);
  return S.unitSel[cat.id] || cat.def;
}

const unitsConv = makeConverter($('#view-units'), {
  chips: true,
  neg: true,
  pair: unitPair,
  describe: id => {
    const u = unitOf(catOf(S.cat), id);
    return { name: u.name, sym: u.sym };
  },
  convert: (v, f, t) => {
    const cat = catOf(S.cat);
    return unitOf(cat, t).fromBase(unitOf(cat, f).toBase(v));
  },
  format: v => (isFinite(v) ? fmt(v, 10) : '—'),
  info: () => {
    const cat = catOf(S.cat);
    const [f, t] = unitPair();
    const one = unitOf(cat, t).fromBase(unitOf(cat, f).toBase(1));
    return `1 ${unitOf(cat, f).sym} = ${fmt(one, 8)} ${unitOf(cat, t).sym}`;
  },
  swap: () => {
    const [f, t] = unitPair();
    S.unitSel[S.cat] = [t, f];
    save();
  },
  pick: (i, done) => {
    const cat = catOf(S.cat);
    const pair = unitPair();
    openPicker({
      title: cat.name,
      search: false,
      selected: pair[i],
      sections: [{ items: cat.units.map(u => ({ id: u.id, t1: u.name, rt: u.sym })) }],
      onPick: id => {
        const p = pair.slice();
        if (p[1 - i] === id) p[1 - i] = p[i];
        p[i] = id;
        S.unitSel[cat.id] = p;
        save();
        done();
      },
    });
  },
  renderChips: el => {
    if (!el.childElementCount) {
      el.innerHTML = UNIT_CATS.map(c => `<button class="chip" data-cat="${c.id}"><span class="ico">${c.ico}</span>${c.name}</button>`).join('');
      el.addEventListener('click', e => {
        const b = e.target.closest('.chip');
        if (!b || b.dataset.cat === S.cat) return;
        haptic();
        S.cat = b.dataset.cat;
        save();
        unitsConv.st.active = 0;
        unitsConv.st.fresh = true;
        if (!unitsConv.st.input || unitsConv.st.input === '0') unitsConv.st.input = '1';
        unitsConv.render();
        b.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      });
    }
    el.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c.dataset.cat === S.cat));
  },
});

/* --------------------------------------------------------------- currency */

const RATES_KEY = 'calc.rates';
let rates = (() => { try { return JSON.parse(localStorage.getItem(RATES_KEY)); } catch (e) { return null; } })();
let ratesBusy = false;
let ratesFailed = false;

if (!S.ccy) {
  let region = '';
  try { region = new Intl.Locale(navigator.language).maximize().region || ''; } catch (e) {}
  const local = REGION_CCY[region] || 'EUR';
  S.ccy = local === 'USD' ? ['USD', 'EUR'] : ['USD', local];
  save();
}

async function fetchJSON(url) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 9000);
  try {
    const r = await fetch(url, { signal: ctl.signal, cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

async function loadRates(manual) {
  if (ratesBusy) return;
  ratesBusy = true;
  moneyConv.render();
  let next = null;
  try {
    const r = await fetchJSON('https://open.er-api.com/v6/latest/USD');
    if (r.result !== 'success' || !r.rates) throw new Error('bad response');
    next = { rates: r.rates, ts: r.time_last_update_unix * 1000, src: 'ExchangeRate-API' };
  } catch (e) {
    try {
      const r = await fetchJSON('https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json');
      const out = {};
      for (const [k, v] of Object.entries(r.usd || {})) {
        const code = k.toUpperCase();
        if (/^[A-Z]{3}$/.test(code) && ccyName(code) !== code) out[code] = v;
      }
      out.USD = 1;
      next = { rates: out, ts: Date.parse(r.date + 'T00:00:00Z'), src: 'fawazahmed0 currency-api' };
    } catch (e2) {}
  }
  ratesBusy = false;
  if (next) {
    next.fetched = Date.now();
    rates = next;
    ratesFailed = false;
    try { localStorage.setItem(RATES_KEY, JSON.stringify(rates)); } catch (e) {}
    if (manual) toast('Rates updated');
  } else {
    ratesFailed = true;
    if (manual || !rates) toast('Couldn’t reach the rates service');
  }
  moneyConv.render();
}

function maybeRefreshRates() {
  if (!rates || Date.now() - rates.fetched > 3 * 3600e3) loadRates(false);
}

function fmtMoney(v) {
  if (!isFinite(v)) return '—';
  const a = Math.abs(v);
  const max = a === 0 || a >= 1 ? 2 : Math.min(8, 3 - Math.floor(Math.log10(a)));
  return v.toLocaleString('en-US', { minimumFractionDigits: a >= 1 || a === 0 ? 2 : 0, maximumFractionDigits: max }).replace('-', '−');
}

function fmtWhen(ms) {
  const d = new Date(ms);
  const sameDay = d.toDateString() === new Date().toDateString();
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return sameDay ? 'today ' + time : d.toLocaleDateString([], { day: 'numeric', month: 'short' }) + ', ' + time;
}

const moneyConv = makeConverter($('#view-money'), {
  pair: () => S.ccy,
  describe: c => ({ name: c, sym: ccyName(c), flag: ccyFlag(c) }),
  convert: (v, f, t) => (rates && rates.rates[f] && rates.rates[t] ? (v * rates.rates[t]) / rates.rates[f] : NaN),
  format: fmtMoney,
  info: () => {
    const [f, t] = S.ccy;
    const r = rates && rates.rates[f] && rates.rates[t] ? rates.rates[t] / rates.rates[f] : NaN;
    let dot, msg;
    if (ratesBusy) { dot = ''; msg = 'Updating rates…'; }
    else if (!rates) { dot = 'off'; msg = 'No rates yet. Connect to the internet'; }
    else {
      const age = Date.now() - rates.ts;
      dot = ratesFailed || age > 48 * 3600e3 ? 'stale' : '';
      msg = `1 ${f} = ${isFinite(r) ? fmtMoney(r) : '—'} ${t} · ${fmtWhen(rates.ts)}`;
    }
    return `<span class="dot ${dot}"></span><span>${msg}</span>
      <button class="${ratesBusy ? 'busy' : ''}" onclick="loadRates(true)" aria-label="Refresh rates">${REFRESH}</button>`;
  },
  swap: () => {
    S.ccy = [S.ccy[1], S.ccy[0]];
    save();
  },
  pick: (i, done) => {
    const all = rates ? Object.keys(rates.rates).sort() : POPULAR_CCY.slice().sort();
    const item = c => ({ id: c, t1: c, t2: ccyName(c), flag: ccyFlag(c) });
    openPicker({
      title: i === 0 ? 'From currency' : 'To currency',
      search: true,
      selected: S.ccy[i],
      sections: [
        { name: 'Popular', items: POPULAR_CCY.filter(c => all.includes(c)).map(item), hideOnSearch: true },
        { name: 'All currencies', items: all.map(item) },
      ],
      onPick: id => {
        const p = S.ccy.slice();
        if (p[1 - i] === id) p[1 - i] = p[i];
        p[i] = id;
        S.ccy = p;
        save();
        done();
      },
    });
  },
});
window.loadRates = loadRates;

/* ----------------------------------------------------------------- sheets */

let sheetOpen = false;
let sheetClick = null;
let sheetBuild = null;

function openSheet({ title, action, onAction, search, build, onClick }) {
  $('#sheetTitle').textContent = title;
  const a = $('#sheetAction');
  a.textContent = action || 'Done';
  a.onclick = () => (onAction ? onAction() : closeSheet());
  $('#searchWrap').style.display = search ? '' : 'none';
  $('#search').value = '';
  sheetBuild = build;
  sheetClick = onClick;
  $('#sheetList').innerHTML = build('');
  $('#sheetList').scrollTop = 0;
  $('#scrim').classList.add('on');
  $('#sheet').classList.add('on');
  sheetOpen = true;
  const sel = $('#sheetList .row.sel');
  if (sel && !search) sel.scrollIntoView({ block: 'center' });
}

function closeSheet() {
  $('#search').blur();
  $('#scrim').classList.remove('on');
  $('#sheet').classList.remove('on');
  sheetOpen = false;
}

$('#scrim').addEventListener('click', closeSheet);
$('#search').addEventListener('input', e => {
  $('#sheetList').innerHTML = sheetBuild(e.target.value.trim().toLowerCase());
  $('#sheetList').scrollTop = 0;
});
$('#sheetList').addEventListener('click', e => {
  const r = e.target.closest('[data-id]');
  if (r && sheetClick) { haptic(); sheetClick(r.dataset.id); }
});

// Swipe the sheet down to dismiss.
(() => {
  const sh = $('#sheet');
  let y0 = null;
  sh.addEventListener('touchstart', e => {
    const onHandle = e.target.closest('.grabber, .sheet-head');
    y0 = onHandle || $('#sheetList').scrollTop <= 0 ? e.touches[0].clientY : null;
  }, { passive: true });
  sh.addEventListener('touchmove', e => {
    if (y0 === null) return;
    const dy = e.touches[0].clientY - y0;
    if (dy > 0) { sh.style.transition = 'none'; sh.style.transform = `translateY(${dy}px)`; }
  }, { passive: true });
  sh.addEventListener('touchend', e => {
    if (y0 === null) return;
    const dy = e.changedTouches[0].clientY - y0;
    sh.style.transition = '';
    sh.style.transform = '';
    if (dy > 110) closeSheet();
    y0 = null;
  });
})();

const CHECK = '<svg class="check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5L20 7"/></svg>';

function openPicker({ title, search, sections, selected, onPick }) {
  openSheet({
    title,
    search,
    build: q => {
      const match = it => !q || it.id.toLowerCase().includes(q) || (it.t1 + ' ' + (it.t2 || '')).toLowerCase().includes(q);
      const html = sections
        .filter(s => !(q && s.hideOnSearch))
        .map(s => {
          const items = s.items.filter(match);
          if (!items.length) return '';
          return (s.name ? `<div class="sec">${s.name}</div>` : '') + items.map(it => `
            <button class="row ${it.id === selected ? 'sel' : ''}" data-id="${it.id}">
              ${it.flag ? `<span class="flag">${it.flag}</span>` : ''}
              <span class="txt"><div class="t1">${it.t1}</div>${it.t2 ? `<div class="t2">${it.t2}</div>` : ''}</span>
              ${it.rt ? `<span class="rt">${it.rt}</span>` : ''}
              ${it.id === selected ? CHECK : ''}
            </button>`).join('');
        })
        .join('');
      return html || '<div class="empty">No matches</div>';
    },
    onClick: id => {
      onPick(id);
      closeSheet();
    },
  });
}

function openHistory() {
  const build = () => (S.hist.length
    ? S.hist.map((h, i) => `
        <button class="hist-row" data-id="${i}">
          <div class="e">${h.e}</div><div class="r">${fmt(h.r)}</div>
        </button>`).join('<div class="hist-sep"></div>')
    : '<div class="empty">No calculations yet.<br>Your results will appear here.</div>');
  openSheet({
    title: 'History',
    action: S.hist.length ? 'Clear' : 'Done',
    onAction: () => {
      if (S.hist.length) { S.hist = []; save(); toast('History cleared'); }
      closeSheet();
    },
    build,
    onClick: id => {
      const h = S.hist[+id];
      if (!h) return;
      const t = last();
      if (justEval || !tokens.length) {
        tokens = [{ t: 'num', v: numStr(h.r) }];
        justEval = true;
        errored = false;
        lastExpr = h.e;
      } else if (t && t.t === 'num') t.v = numStr(h.r);
      else tokens.push({ t: 'num', v: numStr(h.r) });
      closeSheet();
      renderCalc();
    },
  });
}
$('#histBtn').addEventListener('click', () => { haptic(); openHistory(); });

/* -------------------------------------------------------------- navigation */

const VIEWS = ['calc', 'units', 'money'];

function setView(v) {
  S.view = v;
  save();
  const idx = VIEWS.indexOf(v);
  $$('.view').forEach(el => el.classList.toggle('on', el.id === 'view-' + v));
  $$('#seg button').forEach(b => b.classList.toggle('on', b.dataset.view === v));
  $('#segThumb').style.transform = `translateX(${idx * 100}%)`;
  $('#histBtn').classList.toggle('hide', v !== 'calc');
  if (v === 'calc') renderCalc();
  if (v === 'units') unitsConv.render();
  if (v === 'money') { moneyConv.render(); maybeRefreshRates(); }
}

$('#seg').addEventListener('click', e => {
  const b = e.target.closest('button[data-view]');
  if (b && b.dataset.view !== S.view) { haptic(); setView(b.dataset.view); }
});

window.handleBack = () => {
  if (sheetOpen) { closeSheet(); return true; }
  if (S.view !== 'calc') { setView('calc'); return true; }
  return false;
};

// Hardware keyboard support (also handy in emulators / Chromebooks).
document.addEventListener('keydown', e => {
  if (sheetOpen || e.metaKey || e.ctrlKey) return;
  let k = e.key;
  if (S.view === 'calc') {
    const map = { Enter: '=', '=': '=', Backspace: 'back', Escape: 'back', '(': 'lp', ')': 'rp', '%': 'pct', '^': 'pow', x: '*', X: '*' };
    k = map[k] || k;
    if (e.key === 'Escape') { clearAll(); renderCalc(); return; }
    if (/^[\d.+\-*/=]$/.test(k) || ['back', 'lp', 'rp', 'pct', 'pow'].includes(k)) { e.preventDefault(); calcKey(k); }
  } else {
    const conv = S.view === 'units' ? unitsConv : moneyConv;
    const map = { Backspace: 'back', Escape: 'ac' };
    k = map[k] || k;
    if (/^[\d.]$/.test(k) || k === 'back' || k === 'ac') { e.preventDefault(); conv.key(k); }
  }
});

document.addEventListener('contextmenu', e => e.preventDefault());
window.addEventListener('resize', () => { if (S.view === 'calc') fitMain(); });
window.addEventListener('online', () => { if (S.view === 'money') loadRates(false); });

setView(VIEWS.includes(S.view) ? S.view : 'calc');
renderCalc();
unitsConv.render();
moneyConv.render();
maybeRefreshRates();
