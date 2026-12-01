/* ABRI · Modelo 1 — Almofada-coração pós-cirurgia (axila)
 * Desenho gerado de raiz (curvas Bézier) a partir de parâmetros.
 * Referência de convenções e ordem de grandeza: «Heart Post-Surgery Pillow» (Moda / Stitch Pink,
 * ≈ 40 cm de largura, margem 1/2", abertura 3"). Medidas por defeito PROVISÓRIAS —
 * a validar com o clube de costura, a LPCC e equipas clínicas.
 */
(function (G) {
  'use strict';
  const M = G.ABRI_MODELOS = G.ABRI_MODELOS || [];
  const g = () => G.ABRI_GEOM;

  const PRESETS = {
    P: { largura: 32, altura: 26, fenda: 4, lobulo: 0.55, bico: 0.35 },
    M: { largura: 38, altura: 30, fenda: 5, lobulo: 0.55, bico: 0.35 },
    G: { largura: 44, altura: 34, fenda: 5.5, lobulo: 0.55, bico: 0.35 }
  };

  // contorno da linha de costura (mm), centrado em x=0, topo dos lóbulos em y=0
  function coracao(v) {
    const { add } = g();
    const W = v.largura * 10, H = v.altura * 10, c = v.fenda * 10, r = v.lobulo, b = v.bico;
    const D = [0, c];                       // fundo da fenda
    const T = [W * 0.255, 0];               // topo do lóbulo
    const S = [W / 2, H * (0.27 + 0.1 * r)];// ponto mais largo
    const P = [0, H];                       // bico
    const right = g().path(D, [
      { c: [add(D, [W * 0.035, -c * 0.85]), add(T, [-W * (0.09 + 0.06 * r), 0]), T] },
      { c: [add(T, [W * (0.1 + 0.08 * r), 0]), add(S, [0, -H * (0.12 + 0.12 * r)]), S] },
      { c: [add(S, [0, H * (0.18 + 0.1 * r)]), add(P, [W * (0.06 + 0.22 * b), -H * (0.22 + 0.12 * b)]), P] }
    ], 60);
    const left = right.slice(1, -1).reverse().map(p => [-p[0], p[1]]);
    return { full: right.concat(left), right, D, T, S, P };
  }

  function build(v, t) {
    const G2 = g(), sa = v.margem * 10;
    const pieces = [];
    const h = coracao(v);
    const half = v.dobra;
    // abertura para virar: no lado direito, centrada um pouco abaixo do ponto mais largo
    const sS = G2.locate(h.full, h.S) + 25;
    const ab = v.abertura * 10;
    const a0 = G2.along(h.full, sS - ab / 2).p, a1 = G2.along(h.full, sS + ab / 2).p;
    const notches = [a0, a1];
    const marks = [];
    if (v.alca) { // pontos de fixação da alça no topo dos lóbulos
      notches.push(h.T, [-h.T[0], h.T[1]]);
    }
    let net, fold = null, grain;
    if (half) {
      net = h.right.slice();
      fold = { a: h.D, b: h.P };
      grain = { a: [h.S[0] * 0.25, h.P[1] * 0.35], b: [h.S[0] * 0.25, h.P[1] * 0.75] };
      // na meia peça só ficam os piques do lado direito
      for (let i = notches.length - 1; i >= 0; i--) if (notches[i][0] < -1) notches.splice(i, 1);
    } else {
      net = h.full;
      grain = { a: [0, h.P[1] * 0.42], b: [0, h.P[1] * 0.8] };
    }
    const label = half ? [h.S[0] * 0.55, h.P[1] * 0.42] : [0, h.P[1] * 0.3];
    const coracaoPc = {
      id: 'coracao', nome: t('pc.coracao'), qty: 2, material: t('mat.tecido'),
      net, sa, fold, notches, marks, grain, label, fs: 6,
      nota: half ? t('nota.dobra') : t('nota.frente_costas'),
      textos: [{ p: G2.add(G2.lerp(a0, a1, 0.5), [-14, 0]), t: t('txt.abertura', { cm: v.abertura }), s: 3.2, rot: 72 }]
    };
    // graduação P/M/G encaixada (só molde de papel)
    if (v.graduar) {
      const cores = { P: '#ff5050', M: '#2364ff', G: '#c89600' };
      coracaoPc.grades = Object.keys(PRESETS).map(k => {
        const hh = coracao(Object.assign({}, v, PRESETS[k]));
        // alinhar pelo fundo da fenda
        const dy = h.D[1] - hh.D[1];
        const nn = (half ? hh.right : hh.full).map(p => [p[0], p[1] + dy]);
        const tmp = G2.finishPiece({ net: nn, sa, fold: half ? { a: [0, hh.D[1] + dy], b: [0, hh.P[1] + dy] } : null });
        return { cut: tmp.cut, cor: cores[k], nome: k };
      });
    }
    pieces.push(G2.finishPiece(coracaoPc));

    if (v.bolso) {
      const w = v.bolso_l * 10, hh = v.bolso_a * 10;
      pieces.push(G2.finishPiece({
        id: 'bolso', nome: t('pc.bolso'), qty: 2, material: t('mat.tecido'),
        net: [[0, 0], [w, 0], [w, hh], [0, hh]], sa, join: 'miter', grain: { a: [w * 0.85, hh * 0.25], b: [w * 0.85, hh * 0.75] },
        notches: [[w / 2 - 25, hh], [w / 2 + 25, hh]], nota: t('nota.bolso'), fs: 3.6
      }));
    }
    if (v.alca) {
      const L = v.alca_c * 10, w = 25; // tira 2,5 cm acabada ×2 + margens
      pieces.push(G2.finishPiece({
        id: 'alca', nome: t('pc.alca'), qty: 1, material: t('mat.tecido'),
        net: [[0, 0], [w * 2, 0], [w * 2, L], [0, L]], sa: 6, join: 'miter',
        marks: [{ a: [w, 0], b: [w, L] }], grain: { a: [w * 0.5, L * 0.4], b: [w * 0.5, L * 0.6] },
        label: [w, L * 0.15], nota: t('nota.alca'), fs: 3.2
      }));
    }
    return pieces;
  }

  M.push({
    id: 'almofada-coracao',
    nome: 'mod.coracao',
    descricao: 'mod.coracao.desc',
    estado: 'proto',
    presets: PRESETS,
    params: [
      { id: 'tamanho', tipo: 'preset', def: 'M', opcoes: ['P', 'M', 'G'], grupo: 'g.forma' },
      { id: 'largura', tipo: 'num', def: 38, min: 20, max: 60, step: 0.5, un: 'cm', grupo: 'g.forma' },
      { id: 'altura', tipo: 'num', def: 30, min: 16, max: 50, step: 0.5, un: 'cm', grupo: 'g.forma' },
      { id: 'fenda', tipo: 'num', def: 5, min: 1, max: 12, step: 0.5, un: 'cm', grupo: 'g.forma' },
      { id: 'lobulo', tipo: 'num', def: 0.55, min: 0, max: 1, step: 0.05, un: '', grupo: 'g.forma' },
      { id: 'bico', tipo: 'num', def: 0.35, min: 0, max: 1, step: 0.05, un: '', grupo: 'g.forma' },
      { id: 'margem', tipo: 'num', def: 1.2, min: 0, max: 2.5, step: 0.1, un: 'cm', grupo: 'g.costura' },
      { id: 'abertura', tipo: 'num', def: 7.5, min: 4, max: 15, step: 0.5, un: 'cm', grupo: 'g.costura' },
      { id: 'dobra', tipo: 'bool', def: false, grupo: 'g.costura' },
      { id: 'graduar', tipo: 'bool', def: false, grupo: 'g.costura' },
      { id: 'bolso', tipo: 'bool', def: false, grupo: 'g.extras' },
      { id: 'bolso_l', tipo: 'num', def: 10, min: 6, max: 18, step: 0.5, un: 'cm', grupo: 'g.extras', se: 'bolso' },
      { id: 'bolso_a', tipo: 'num', def: 14, min: 6, max: 20, step: 0.5, un: 'cm', grupo: 'g.extras', se: 'bolso' },
      { id: 'alca', tipo: 'bool', def: false, grupo: 'g.extras' },
      { id: 'alca_c', tipo: 'num', def: 110, min: 40, max: 160, step: 5, un: 'cm', grupo: 'g.extras', se: 'alca' }
    ],
    build
  });
})(typeof window !== 'undefined' ? window : globalThis);
