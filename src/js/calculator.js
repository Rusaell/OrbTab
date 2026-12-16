/*
 * SPDX-License-Identifier: GPL-3.0-or-later
 * Copyright (C) 2026 OrbTab Contributors
 *
 * CSP-safe recursive-descent mathematical expression evaluator (zero eval / Function).
 */

const CONSTANTS = {
  pi: Math.PI,
  e: Math.E,
  phi: (1 + Math.sqrt(5)) / 2
};

function factorial(n) {
  if (!Number.isInteger(n) || n < 0 || n > 170) {
    throw new Error("Domain");
  }
  let res = 1;
  for (let i = 2; i <= n; i += 1) res *= i;
  return res;
}

function balanceParentheses(str) {
  let openDepth = 0;
  let missingLeadingOpens = 0;
  for (let j = 0; j < str.length; j += 1) {
    const c = str[j];
    if (c === "(") {
      openDepth += 1;
    } else if (c === ")") {
      if (openDepth > 0) openDepth -= 1;
      else missingLeadingOpens += 1;
    }
  }
  if (missingLeadingOpens === 0 && openDepth === 0) return str;
  return "(".repeat(missingLeadingOpens) + str + ")".repeat(openDepth);
}

function tokenize(raw) {
  const cleaned = String(raw || "")
    .replace(/\s+/g, "")
    .replace(/=+$/g, "")
    .replace(/,/g, ".")
    .replace(/[×·]/g, "*")
    .replace(/[÷:]/g, "/")
    .replace(/[−–—]/g, "-")
    .replace(/π/g, "pi")
    .replace(/√/g, "sqrt")
    .replace(/\*\*/g, "^");

  const s = balanceParentheses(cleaned);

  const tokens = [];
  let i = 0;

  while (i < s.length) {
    const ch = s[i];
    if ((ch >= "0" && ch <= "9") || ch === ".") {
      let end = i + 1;
      let dots = ch === "." ? 1 : 0;
      while (end < s.length) {
        const c = s[end];
        if (c >= "0" && c <= "9") {
          end += 1;
        } else if (c === "." && dots === 0) {
          dots += 1;
          end += 1;
        } else {
          break;
        }
      }
      const numStr = s.slice(i, end);
      if (numStr === ".") throw new Error("Syntax");
      tokens.push({ type: "num", val: Number(numStr) });
      i = end;
      continue;
    }

    if ((ch >= "a" && ch <= "z") || (ch >= "A" && ch <= "Z")) {
      let end = i + 1;
      while (end < s.length && /[a-zA-Z0-9]/.test(s[end])) end += 1;
      tokens.push({ type: "ident", val: s.slice(i, end).toLowerCase() });
      i = end;
      continue;
    }

    if ("+-*/^()%!".includes(ch)) {
      tokens.push({ type: "op", val: ch });
      i += 1;
      continue;
    }

    throw new Error("Syntax");
  }

  // Insert implicit multiplication: e.g. 2pi, 2(3+4), (2)(3), 3sqrt(9)
  const out = [];
  for (let k = 0; k < tokens.length; k += 1) {
    const cur = tokens[k];
    if (out.length > 0) {
      const prev = out[out.length - 1];
      const prevIsVal =
        prev.type === "num" ||
        (prev.type === "ident" && prev.val in CONSTANTS) ||
        (prev.type === "op" && (prev.val === ")" || prev.val === "%" || prev.val === "!"));
      const curStartsVal =
        cur.type === "num" ||
        cur.type === "ident" ||
        (cur.type === "op" && cur.val === "(");
      if (prevIsVal && curStartsVal) {
        out.push({ type: "op", val: "*" });
      }
    }
    out.push(cur);
  }
  return out;
}

export function formatCalcNumber(val) {
  if (!Number.isFinite(val)) return null;
  if (Object.is(val, -0) || Math.abs(val) < 1e-15) return "0";
  const abs = Math.abs(val);
  if (abs >= 1e12 || (abs > 0 && abs < 1e-8)) {
    return val.toExponential(6).replace(/\.?0+e/, "e");
  }
  const clean = Number(val.toPrecision(12));
  return String(clean);
}

export function evaluateMathExpression(raw, angleMode = "deg") {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return { ok: false, empty: true, value: null, formatted: "" };
  if (trimmed.length > 300) return { ok: false, empty: false, value: null, formatted: "" };

  try {
    const tokens = tokenize(trimmed);
    if (tokens.length === 0) return { ok: false, empty: true, value: null, formatted: "" };

    let pos = 0;
    const peek = () => tokens[pos] || null;
    const consume = () => {
      const tk = tokens[pos];
      pos += 1;
      return tk;
    };
    const toRad = (x) => (angleMode === "deg" ? (x * Math.PI) / 180 : x);
    const fromRad = (x) => (angleMode === "deg" ? (x * 180) / Math.PI : x);

    const cleanTrig = (v) => (Math.abs(v) < 1e-14 ? 0 : v);
    const applyFunc = (name, arg) => {
      switch (name) {
        case "sin": return cleanTrig(Math.sin(toRad(arg)));
        case "cos": return cleanTrig(Math.cos(toRad(arg)));
        case "tan": {
          const rad = toRad(arg);
          if (Math.abs(Math.cos(rad)) < 1e-15) throw new Error("Domain");
          return Math.tan(rad);
        }
        case "asin": return fromRad(Math.asin(arg));
        case "acos": return fromRad(Math.acos(arg));
        case "atan": return fromRad(Math.atan(arg));
        case "sqrt": return Math.sqrt(arg);
        case "cbrt": return Math.cbrt(arg);
        case "abs": return Math.abs(arg);
        case "ln": return Math.log(arg);
        case "log": return Math.log10(arg);
        case "exp": return Math.exp(arg);
        case "floor": return Math.floor(arg);
        case "ceil": return Math.ceil(arg);
        case "round": return Math.round(arg);
        default: throw new Error("UnknownFunc");
      }
    };

    const parseExpr = () => {
      let left = parseTerm();
      while (peek()?.type === "op" && (peek().val === "+" || peek().val === "-")) {
        const op = consume().val;
        const right = parseTerm();
        left = op === "+" ? left + right : left - right;
      }
      return left;
    };

    const parseTerm = () => {
      let left = parseUnary();
      while (peek()?.type === "op" && (peek().val === "*" || peek().val === "/")) {
        const op = consume().val;
        const right = parseUnary();
        if (op === "/") {
          if (right === 0) throw new Error("DivZero");
          left /= right;
        } else {
          left *= right;
        }
      }
      return left;
    };

    const parseUnary = () => {
      if (peek()?.type === "op" && (peek().val === "+" || peek().val === "-")) {
        const op = consume().val;
        const val = parseUnary();
        return op === "-" ? -val : val;
      }
      return parsePower();
    };

    const parsePower = () => {
      const base = parsePostfix();
      if (peek()?.type === "op" && peek().val === "^") {
        consume();
        const exp = parseUnary();
        return Math.pow(base, exp);
      }
      return base;
    };

    const parsePostfix = () => {
      let val = parsePrimary();
      while (peek()?.type === "op" && (peek().val === "%" || peek().val === "!")) {
        const op = consume().val;
        val = op === "%" ? val / 100 : factorial(val);
      }
      return val;
    };

    const parsePrimary = () => {
      const tk = peek();
      if (!tk) throw new Error("Syntax");

      if (tk.type === "num") {
        consume();
        return tk.val;
      }

      if (tk.type === "ident") {
        consume();
        if (tk.val in CONSTANTS) {
          return CONSTANTS[tk.val];
        }
        if (peek()?.type === "op" && peek().val === "(") {
          consume();
          const arg = parseExpr();
          if (peek()?.type !== "op" || peek().val !== ")") throw new Error("Paren");
          consume();
          return applyFunc(tk.val, arg);
        }
        // Allow shorthand like sqrt9 or sin30
        const arg = parseUnary();
        return applyFunc(tk.val, arg);
      }

      if (tk.type === "op" && tk.val === "(") {
        consume();
        const val = parseExpr();
        if (peek()?.type !== "op" || peek().val !== ")") throw new Error("Paren");
        consume();
        return val;
      }

      throw new Error("Syntax");
    };

    const value = parseExpr();
    if (pos !== tokens.length || !Number.isFinite(value)) {
      return { ok: false, empty: false, value: null, formatted: "" };
    }
    const formatted = formatCalcNumber(value);
    if (formatted === null) {
      return { ok: false, empty: false, value: null, formatted: "" };
    }
    return { ok: true, empty: false, value, formatted };
  } catch {
    return { ok: false, empty: false, value: null, formatted: "" };
  }
}
