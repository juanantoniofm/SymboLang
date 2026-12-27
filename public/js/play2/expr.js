// Tiny expression language for the design-rules DSL: numbers, names, calls, + - * / %, comparisons, && || !.
// No eval, no property access: the only things an expression can reach are the names its env gives it.
const TOK = /\s*(?:(\d+\.?\d*(?:e[+-]?\d+)?|\.\d+)|([A-Za-z_$][\w$]*)|(<=|>=|==|!=|&&|\|\||[-+*\/%<>!(),]))/y;
export function tokenize(src) {
  const out = []; TOK.lastIndex = 0; let m, end = 0;
  while ((m = TOK.exec(src))) { end = TOK.lastIndex; out.push(m[1] !== undefined ? { t: "n", v: +m[1] } : m[2] !== undefined ? { t: "id", v: m[2] } : { t: "op", v: m[3] }); }
  if (src.slice(end).trim()) throw new Error(`expr: bad character near "${src.slice(end).trim().slice(0, 12)}" in "${src}"`);
  return out;
}
const BP = { "||": 1, "&&": 2, "==": 3, "!=": 3, "<": 4, ">": 4, "<=": 4, ">=": 4, "+": 5, "-": 5, "*": 6, "/": 6, "%": 6 };
export function parse(src) {
  const t = tokenize(src); let i = 0;
  const peek = () => t[i], next = () => t[i++];
  const expect = (v) => { const k = next(); if (!k || k.v !== v) throw new Error(`expr: expected "${v}" in "${src}"`); };
  function prefix() {
    const k = next(); if (!k) throw new Error(`expr: unexpected end in "${src}"`);
    if (k.t === "n") return { n: k.v };
    if (k.t === "id") {
      if (peek() && peek().v === "(") { next(); const args = []; if (peek() && peek().v !== ")") { do args.push(expr(0)); while (peek() && peek().v === "," && next()); } expect(")"); return { call: k.v, args }; }
      return { id: k.v };
    }
    if (k.v === "(") { const e = expr(0); expect(")"); return e; }
    if (k.v === "-") return { un: "-", e: expr(7) };
    if (k.v === "!") return { un: "!", e: expr(7) };
    throw new Error(`expr: unexpected "${k.v}" in "${src}"`);
  }
  function expr(min) {
    let l = prefix();
    for (;;) { const k = peek(); if (!k || k.t !== "op" || !(k.v in BP) || BP[k.v] <= min) break; next(); l = { bin: k.v, l, r: expr(BP[k.v]) }; }
    return l;
  }
  const e = expr(0); if (i < t.length) throw new Error(`expr: trailing "${t[i].v}" in "${src}"`);
  return e;
}
const cache = new Map();
export const compile = (src) => { let a = cache.get(src); if (!a) { a = parse(src); cache.set(src, a); } return a; };
// names: Set of identifiers an expression uses (for validation)
export function names(ast, out = { ids: new Set(), calls: new Set() }) {
  if (ast.id) out.ids.add(ast.id); if (ast.call) { out.calls.add(ast.call); ast.args.forEach((a) => names(a, out)); }
  if (ast.bin) { names(ast.l, out); names(ast.r, out); } if (ast.un) names(ast.e, out);
  return out;
}
// env: { get(name) -> value | undefined, call(name, args) -> value }
// NA: "this rule does not apply" (a unique value). Computed garbage (NaN, 1/0) is a different thing and fails the rule.
export const NA = Symbol("NA");
export function evaluate(ast, env) {
  if (typeof ast === "string") ast = compile(ast);
  const ev = (a) => {
    if ("n" in a) return a.n;
    if (a.id) { const v = env.get(a.id); if (v === undefined) throw new Error(`expr: unknown name "${a.id}"`); return v; }
    if (a.call === "if" && a.args.length === 3) return ev(a.args[0]) ? ev(a.args[1]) : ev(a.args[2]); // lazy: only the chosen branch runs
    if (a.call) return env.call(a.call, a.args.map(ev));
    if (a.un) { const v = ev(a.e); return a.un === "-" ? -v : v ? 0 : 1; }
    const l = ev(a.l); if (a.bin === "&&") return l ? ev(a.r) : 0; if (a.bin === "||") return l ? l : ev(a.r);
    const r = ev(a.r);
    switch (a.bin) { case "+": return l + r; case "-": return l - r; case "*": return l * r; case "/": return r === 0 ? NaN : l / r; case "%": return r === 0 ? NaN : ((l % r) + r) % r;
      case "<": return +(l < r); case ">": return +(l > r); case "<=": return +(l <= r); case ">=": return +(l >= r); case "==": return +(l === r); case "!=": return +(l !== r); }
    throw new Error("expr: bad node");
  };
  return ev(ast);
}
