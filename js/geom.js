/* ABRI · motor geométrico comum (unidades: mm, eixo y para baixo)
 * Cada modelo desenha a LINHA DE COSTURA (net) de cada peça; aqui calcula-se
 * a linha de corte (offset com a margem), piques, dobras e a exportação SVG.
 * Offset com Clipper (Angus Johnson, Boost Software License) em vendor/clipper.js.
 */
(function (G) {
  'use strict';
  const ClipperLib = G.ClipperLib || (typeof require !== 'undefined' ? require('../vendor/clipper.js') : null);
  const SCALE = 1000; // Clipper trabalha com inteiros: 1 µm

  // ---------- curvas ----------
  function cubic(p0, p1, p2, p3, n) {
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, u = 1 - t;
      pts.push([
        u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
        u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]
      ]);
    }
    return pts;
  }
  // path: lista de segmentos {c:[p1,p2,p3]} ou {l:p} a partir de start
  function path(start, segs, n) {
    n = n || 48;
    let pts = [start.slice()], cur = start;
    for (const s of segs) {
      if (s.l) { pts.push(s.l.slice()); cur = s.l; }
      else { const c = cubic(cur, s.c[0], s.c[1], s.c[2], n); pts = pts.concat(c.slice(1)); cur = s.c[2]; }
    }
    return pts;
  }
  const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const mul = (a, k) => [a[0] * k, a[1] * k];
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

  function polyLength(pts, closed) {
    let L = 0;
    for (let i = 1; i < pts.length; i++) L += dist(pts[i - 1], pts[i]);
    if (closed) L += dist(pts[pts.length - 1], pts[0]);
    return L;
  }
  function dedupe(pts) {
    const out = [];
    for (const p of pts) if (!out.length || dist(out[out.length - 1], p) > 1e-6) out.push(p);
    if (out.length > 2 && dist(out[0], out[out.length - 1]) < 1e-6) out.pop();
    return out;
  }
  function area(pts) {
    let a = 0;
    for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; }
    return a / 2;
  }
  function bbox(polys) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const P of polys) for (const p of P) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
    return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
  }
  // ponto + normal exterior a uma distância s (mm) ao longo de um contorno fechado
  function along(pts, s) {
    const n = pts.length, L = polyLength(pts, true);
    s = ((s % L) + L) % L;
    const ccw = area(pts) > 0; // em coordenadas y-para-baixo, area>0 = sentido horário no ecrã
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n], d = dist(a, b);
      if (s <= d || i === n - 1) {
        const t = d ? s / d : 0, p = lerp(a, b, Math.min(1, t)), tg = d ? mul(sub(b, a), 1 / d) : [1, 0];
        const nrm = ccw ? [-tg[1], tg[0]] : [tg[1], -tg[0]];
        return { p, n: nrm, t: tg };
      }
      s -= d;
    }
  }
  // distância ao longo do contorno do vértice mais próximo de q
  function locate(pts, q) {
    let best = Infinity, bs = 0, acc = 0;
    for (let i = 0; i < pts.length; i++) {
      const d = dist(pts[i], q);
      if (d < best) { best = d; bs = acc; }
      acc += dist(pts[i], pts[(i + 1) % pts.length]);
    }
    return bs;
  }

  // ---------- Clipper ----------
  const toC = P => P.map(p => ({ X: Math.round(p[0] * SCALE), Y: Math.round(p[1] * SCALE) }));
  const fromC = P => P.map(p => [p.X / SCALE, p.Y / SCALE]);
  function offset(poly, d, join) {
    if (!d) return [poly];
    const co = new ClipperLib.ClipperOffset(2, 0.05 * SCALE);
    co.AddPath(toC(poly), join === 'miter' ? ClipperLib.JoinType.jtMiter : ClipperLib.JoinType.jtRound, ClipperLib.EndType.etClosedPolygon);
    const sol = new ClipperLib.Paths();
    co.Execute(sol, d * SCALE);
    return sol.map(fromC);
  }
  function clip(subject, clipPoly, type) {
    const c = new ClipperLib.Clipper();
    c.AddPaths(subject.map(toC), ClipperLib.PolyType.ptSubject, true);
    c.AddPath(toC(clipPoly), ClipperLib.PolyType.ptClip, true);
    const sol = new ClipperLib.Paths();
    c.Execute(type || ClipperLib.ClipType.ctIntersection, sol, ClipperLib.PolyFillType.pftNonZero, ClipperLib.PolyFillType.pftNonZero);
    return sol.map(fromC);
  }
  function biggest(polys) { return polys.slice().sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)))[0]; }

  /* Peça:
   * { id, nome, qty, material, net:[pts], sa (mm),
   *   fold: {a:[x,y], b:[x,y]}  -> a peça é metade; a margem não se aplica na dobra
   *   notches: [ [x,y] ]        -> pontos na linha de costura
   *   marks: [ {a,b} ]          -> linhas de referência (ex.: abertura, alça)
   *   grain: {a,b}, nota }
   */
  function finishPiece(pc) {
    pc.net = dedupe(pc.net);
    let cut = biggest(offset(pc.net, pc.sa, pc.join));
    if (pc.fold) {
      // half-plane do lado da peça: recortar a margem que passa para lá da dobra
      const a = pc.fold.a, b = pc.fold.b, t = mul(sub(b, a), 1 / dist(a, b)), nrm = [-t[1], t[0]];
      const c = bbox([pc.net]);
      // lado da peça = lado onde está o centróide da net
      const cen = [(c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2];
      const side = Math.sign((cen[0] - a[0]) * nrm[0] + (cen[1] - a[1]) * nrm[1]) || 1;
      const N = mul(nrm, side * 5000), T = mul(t, 5000);
      const half = [sub(a, T), add(b, T), add(add(b, T), N), add(sub(a, T), N)];
      cut = biggest(clip([cut], half));
    }
    pc.cut = dedupe(cut);
    return pc;
  }

  // peça na dobra -> peça inteira (espelhada), para corte a laser numa só camada
  function reflect(p, a, b) {
    const d = sub(b, a), L2 = d[0] * d[0] + d[1] * d[1];
    const t = ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / L2, f = add(a, mul(d, t));
    return [2 * f[0] - p[0], 2 * f[1] - p[1]];
  }
  function unfold(pc) {
    if (!pc.fold) return pc;
    const a = pc.fold.a, b = pc.fold.b, R = p => reflect(p, a, b);
    const c = new ClipperLib.Clipper();
    c.AddPath(toC(pc.net), ClipperLib.PolyType.ptSubject, true);
    c.AddPath(toC(pc.net.map(R)), ClipperLib.PolyType.ptClip, true);
    const sol = new ClipperLib.Paths();
    c.Execute(ClipperLib.ClipType.ctUnion, sol, ClipperLib.PolyFillType.pftNonZero, ClipperLib.PolyFillType.pftNonZero);
    const out = Object.assign({}, pc, {
      net: ClipperLib.JS.Clean(sol, 2).map(fromC).sort((x, y) => Math.abs(area(y)) - Math.abs(area(x)))[0],
      fold: null, grades: null,
      notches: (pc.notches || []).concat((pc.notches || []).map(R)),
      marks: (pc.marks || []).concat((pc.marks || []).map(m => ({ a: R(m.a), b: R(m.b) }))),
      foldLine: { a, b }
    });
    delete out.cut;
    return finishPiece(out);
  }

  // ---------- disposição (prateleiras) ----------
  function layout(pieces, maxW, gap) {
    gap = gap || 15;
    let x = 0, y = 0, rowH = 0, W = 0;
    for (const pc of pieces) {
      const b = bbox([pc.cut].concat((pc.grades || []).map(g => g.cut)));
      if (x > 0 && x + b.w > maxW) { x = 0; y += rowH + gap; rowH = 0; }
      pc.dx = x - b.x0; pc.dy = y - b.y0;
      x += b.w + gap; rowH = Math.max(rowH, b.h); W = Math.max(W, x - gap);
    }
    return { w: W, h: y + rowH };
  }

  // ---------- SVG ----------
  const f = v => (Math.round(v * 100) / 100).toString();
  const dPath = (P, closed) => 'M' + P.map(p => f(p[0]) + ' ' + f(p[1])).join(' L') + (closed === false ? '' : ' Z');
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

  /* opts.modo: 'molde' (impressão em papel) | 'laser' (só corte) | 'laser+marcas'
   * opts.textos(pc) -> linhas de texto da peça (já traduzidas) */
  function toSVG(pieces, opts) {
    const modo = opts.modo || 'molde';
    const laser = modo !== 'molde';
    const marcas = modo !== 'laser';
    const CUT = laser ? '#ff0000' : '#111';
    const MARK = laser ? '#0000ff' : '#555';
    const sw = laser ? 0.01 : 0.35;
    const L = layout(pieces, opts.larguraMesa || 600, 15);
    const M = 10; // margem do documento
    let extraH = 0;
    const comTeste = !laser && !opts.semTeste;
    if (comTeste) extraH = 70; // quadrado de teste + legenda
    const W = Math.max(L.w, comTeste ? 140 : 0) + 2 * M, H = L.h + 2 * M + extraH;
    const o = [];
    o.push(`<?xml version="1.0" encoding="UTF-8"?>`);
    o.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${f(W)}mm" height="${f(H)}mm" viewBox="0 0 ${f(W)} ${f(H)}">`);
    o.push(`<title>${esc(opts.titulo || 'ABRI')}</title>`);
    if (opts.meta) o.push(`<desc>${esc(opts.meta)}</desc>`);
    o.push(`<g id="pecas" transform="translate(${M} ${M})" fill="none" stroke-linejoin="round">`);
    const caixas = [], formas = [];
    for (const pc of pieces) {
      [pc.cut].concat((pc.grades || []).map(g => g.cut)).forEach(P => formas.push(P.map(p => [p[0] + pc.dx + M, p[1] + pc.dy + M])));
      { const b = bbox([pc.cut].concat((pc.grades || []).map(g => g.cut))); caixas.push({ x0: b.x0 + pc.dx + M - 3, y0: b.y0 + pc.dy + M - 3, x1: b.x1 + pc.dx + M + 3, y1: b.y1 + pc.dy + M + 3 }); }
      const tr = P => P.map(p => [p[0] + pc.dx, p[1] + pc.dy]);
      o.push(`<g id="peca-${pc.id}">`);
      // corte
      o.push(`<path class="corte" d="${dPath(tr(pc.cut))}" stroke="${CUT}" stroke-width="${sw}"/>`);
      // graduação (outros tamanhos encaixados) — só no molde de papel
      if (!laser && pc.grades) pc.grades.forEach((g, i) => {
        const dash = ['6 2', '2 2', '8 2 2 2', '1 1.5'][i % 4];
        o.push(`<path class="tamanho" d="${dPath(tr(g.cut))}" stroke="${g.cor || '#2364ff'}" stroke-width="0.3" stroke-dasharray="${dash}"/>`);
      });
      if (marcas) {
        if (!laser && pc.sa) o.push(`<path class="costura" d="${dPath(tr(pc.net))}" stroke="${MARK}" stroke-width="${laser ? sw : 0.25}" stroke-dasharray="3 2"/>`);
        // piques: traço perpendicular para dentro da margem (de net até 2/3 da margem para fora)
        for (const q of (pc.notches || [])) {
          const s = locate(pc.net, q), a = along(pc.net, s);
          const len = Math.max(3, (pc.sa || 6) * 0.7);
          const p0 = a.p, p1 = add(a.p, mul(a.n, len));
          o.push(`<path class="pique" d="${dPath(tr([p0, p1]), false)}" stroke="${MARK}" stroke-width="${laser ? sw : 0.4}"/>`);
        }
        for (const m of (pc.marks || [])) o.push(`<path class="marca" d="${dPath(tr([m.a, m.b]), false)}" stroke="${MARK}" stroke-width="${laser ? sw : 0.4}"/>`);
        if (pc.foldLine) o.push(`<path class="centro" d="${dPath(tr([pc.foldLine.a, pc.foldLine.b]), false)}" stroke="${MARK}" stroke-width="${sw}"/>`);
        if (pc.fold) {
          const a = pc.fold.a, b = pc.fold.b;
          o.push(`<path class="dobra" d="${dPath(tr([a, b]), false)}" stroke="${MARK}" stroke-width="${laser ? sw : 0.5}" stroke-dasharray="${laser ? '' : '10 3 2 3'}"/>`);
        }
      }
      if (!laser) {
        if (pc.grain) {
          const a = tr([pc.grain.a])[0], b = tr([pc.grain.b])[0], t = mul(sub(b, a), 1 / dist(a, b)), n = [-t[1], t[0]];
          const h1 = add(sub(b, mul(t, 5)), mul(n, 2.5)), h2 = sub(sub(b, mul(t, 5)), mul(n, 2.5));
          const g1 = add(add(a, mul(t, 5)), mul(n, 2.5)), g2 = sub(add(a, mul(t, 5)), mul(n, 2.5));
          o.push(`<path class="fio" d="M${f(a[0])} ${f(a[1])} L${f(b[0])} ${f(b[1])} M${f(h1[0])} ${f(h1[1])} L${f(b[0])} ${f(b[1])} L${f(h2[0])} ${f(h2[1])} M${f(g1[0])} ${f(g1[1])} L${f(a[0])} ${f(a[1])} L${f(g2[0])} ${f(g2[1])}" stroke="#555" stroke-width="0.35"/>`);
        }
        const lines = opts.textos ? opts.textos(pc) : [pc.nome];
        const c = pc.label ? tr([pc.label])[0] : (() => { const b = bbox([tr(pc.net)]); return [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]; })();
        const fs = pc.fs || 4.2;
        o.push(`<g class="texto" fill="#111" stroke="none" font-family="Asap, Arial, sans-serif" font-size="${fs}" text-anchor="middle">`);
        lines.forEach((t, i) => o.push(`<text x="${f(c[0])}" y="${f(c[1] + (i - (lines.length - 1) / 2) * fs * 1.3)}"${i === 0 ? ' font-weight="700"' : ''}>${esc(t)}</text>`));
        if (pc.fold) {
          const a = tr([pc.fold.a])[0], b = tr([pc.fold.b])[0], mid = lerp(a, b, 0.5);
          const ang = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
          const tg = mul(sub(b, a), 1 / dist(a, b)), cen = bbox([tr(pc.net)]);
          let nn = [-tg[1], tg[0]];
          if ((cen.x0 + cen.x1) / 2 - mid[0] < 0) nn = mul(nn, -1);
          const pp = add(mid, mul(nn, 3.2));
          o.push(`<text x="${f(pp[0])}" y="${f(pp[1])}" font-size="3" letter-spacing="0.6" transform="rotate(${f(ang)} ${f(pp[0])} ${f(pp[1])})">${esc(opts.txtDobra || 'DOBRA')}</text>`);
        }
        for (const tx of (pc.textos || [])) {
          const p = tr([tx.p])[0];
          o.push(`<text x="${f(p[0])}" y="${f(p[1])}" font-size="${tx.s || 3}"${tx.rot ? ` transform="rotate(${tx.rot} ${f(p[0])} ${f(p[1])})"` : ''}>${esc(tx.t)}</text>`);
        }
        o.push(`</g>`);
      }
      o.push(`</g>`);
    }
    o.push(`</g>`);
    if (comTeste) {
      const y = L.h + M + 15;
      caixas.push({ x0: M, y0: y, x1: Math.min(W, M + 230), y1: y + 52 });
      o.push(`<g id="teste" transform="translate(${M} ${y})" font-family="Asap, Arial, sans-serif" fill="#111">`);
      o.push(`<rect x="0" y="0" width="50" height="50" fill="none" stroke="#111" stroke-width="0.35"/>`);
      o.push(`<text x="25" y="27" font-size="4" text-anchor="middle">5 × 5 cm</text>`);
      (opts.legenda || []).forEach((t, i) => o.push(`<text x="60" y="${6 + i * 6}" font-size="3.6">${esc(t)}</text>`));
      o.push(`</g>`);
    }
    o.push(`</svg>`);
    return { svg: o.join('\n'), w: W, h: H, caixas, formas };
  }

  function tocaRect(polys, x0, y0, x1, y1) {
    const R = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    return polys.some(P => {
      const b = bbox([P]);
      if (b.x1 < x0 || b.x0 > x1 || b.y1 < y0 || b.y0 > y1) return false;
      return clip([P], R).some(Q => Math.abs(area(Q)) > 1);
    });
  }

  G.ABRI_GEOM = { tocaRect, cubic, path, add, sub, mul, dist, lerp, polyLength, dedupe, area, bbox, along, locate, offset, clip, finishPiece, unfold, layout, toSVG };
  if (typeof module !== 'undefined') module.exports = G.ABRI_GEOM;
})(typeof window !== 'undefined' ? window : globalThis);
