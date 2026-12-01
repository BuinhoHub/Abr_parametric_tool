/* ABRI · Modelo 2 — Soutien pós-mastectomia (bralette em malha, com bolsa para prótese)
 * PROTÓTIPO: traçado geométrico próprio, gerado de raiz a partir de medidas corporais.
 * As fórmulas abaixo são um PONTO DE PARTIDA para calibrar com provas de costura
 * (Marion, clube de costura, 8 Fablab) — não são um molde validado.
 * Referências de convenções (só para consulta, não copiadas): tabela de tamanhos EU 32–52,
 * margem 0,8 cm em lingerie, peças em jersey + bolsa em powernet, sentido da elasticidade.
 */
(function (G) {
  'use strict';
  const M = G.ABRI_MODELOS = G.ABRI_MODELOS || [];
  const g = () => G.ABRI_GEOM;

  // tabela genérica EU: peito / sob peito (cm) — provisória
  const PRESETS = {};
  [[34, 80, 66], [36, 84, 70], [38, 88, 74], [40, 92, 78], [42, 96, 82], [44, 100, 86], [46, 104, 90], [48, 108, 94], [50, 112, 98], [52, 116, 102]]
    .forEach(([t, b, ub]) => { PRESETS[t] = { peito: b, sob_peito: ub }; });

  // up-coords (cm, y para cima) -> mm, y para baixo
  const U = p => [p[0] * 10, -p[1] * 10];

  function medidas(v) {
    const C = Math.max(v.peito - v.sob_peito, 6);
    return {
      C,
      wb: Math.max(12, v.sob_peito / 4 - 2.5),       // largura da base da taça (planificada)
      hl: 4.5 + 0.3 * C,                             // altura da taça inferior no ápice
      hu: 4 + 0.25 * C,                              // altura da taça superior até à alça
      b: (0.9 + 0.12 * C) * v.projecao,              // bojo da costura horizontal
      s: 1.5 + 0.1 * C                               // curva da base (raiz do peito)
    };
  }

  function tacaInferior(m) {
    const { wb, hl, b, s } = m;
    const P0 = [0, 0], P1 = [wb, 0.6], Q1 = [wb - 0.8, hl * 0.7], Q0 = [0.6, hl * 0.55];
    const base = g().path(P0, [{ c: [[wb * 0.3, -s], [wb * 0.75, -s], P1] }], 40);
    const topo = g().path(Q1, [{ c: [[wb * 0.62, hl * 0.72 + b], [wb * 0.22, hl * 0.55 + b], Q0] }], 50);
    return { pts: base.concat(topo), base, topo, P0, P1, Q0, Q1 };
  }

  function tacaSuperior(m, Ls, subida, sw) {
    const { hu } = m;
    const U0 = [0, 0], U1 = [Ls, 0];
    const C0 = [0, subida * 0.8];
    const TS = [Ls * 0.6, hu + subida * 0.3], TS2 = [Ls * 0.6 + sw, hu + subida * 0.3];
    const decote = g().path(C0, [{ c: [[Ls * 0.18, C0[1] + hu * 0.12 + subida * 0.25], [Ls * 0.45, TS[1] * 0.55 + subida * 0.3], TS] }], 40);
    const cava = g().path(TS2, [{ c: [[TS2[0] + 0.6, hu * 0.45], [Ls - 0.4, hu * 0.22], U1] }], 40);
    return { pts: [U0].concat(decote, cava), TS, TS2 };
  }

  function build(v, t) {
    const G2 = g(), sa = v.margem * 10, m = medidas(v), sw = v.alca_l;
    const lado = v.lado;               // 'nenhum' | 'esq' | 'dir' | 'ambos'
    const pieces = [];
    const ladoTxt = k => t('lado.' + k);

    // 1 — taça inferior
    const ti = tacaInferior(m);
    const Ls = G2.polyLength(ti.topo, false) / 1; // cm
    const tiNet = ti.pts.map(U);
    const midTop = U(ti.topo[Math.floor(ti.topo.length / 2)]);
    pieces.push(G2.finishPiece({
      id: 'taca-inf', nome: t('pc.taca_inf'), qty: 2, material: t('mat.jersey'),
      net: tiNet, sa, notches: [midTop, U(ti.base[Math.floor(ti.base.length / 2)])],
      grain: { a: U([m.wb * 0.15, m.hl * 0.25]), b: U([m.wb * 0.85, m.hl * 0.25]) },
      label: U([m.wb * 0.5, m.hl * 0.42]), fs: 3.8, nota: t('nota.elast_h')
    }));

    // 2 — taça superior (assimétrica se houver lado com prótese e subida > 0)
    const sup = (subida, nomeExtra, qty) => {
      const ts = tacaSuperior(m, Ls, subida, sw);
      const net = ts.pts.map(U);
      const L = Ls;
      return G2.finishPiece({
        id: 'taca-sup' + (nomeExtra ? '-' + nomeExtra : ''), nome: t('pc.taca_sup') + (nomeExtra ? ' · ' + ladoTxt(nomeExtra) : ''), qty, material: t('mat.jersey'),
        net, sa, notches: [U([L / 2, 0])],
        marks: [{ a: U(ts.TS), b: U(ts.TS2) }],
        grain: { a: U([L * 0.2, m.hu * 0.12]), b: U([L * 0.75, m.hu * 0.12]) },
        label: U([L * 0.45, m.hu * 0.38 + subida * 0.3]), fs: 3.6, nota: t('nota.alca_ponto')
      });
    };
    const assim = v.subida > 0 && lado !== 'nenhum';
    if (!assim) pieces.push(sup(0, '', 2));
    else if (lado === 'ambos') pieces.push(sup(v.subida, '', 2));
    else { pieces.push(sup(v.subida, lado, 1)); pieces.push(sup(0, lado === 'esq' ? 'dir' : 'esq', 1)); }

    // 3 — bolsa para prótese (powernet), mesma forma da taça inferior, abertura em cima
    if (lado !== 'nenhum') {
      pieces.push(G2.finishPiece({
        id: 'bolsa', nome: t('pc.bolsa'), qty: lado === 'ambos' ? 2 : 1, material: t('mat.powernet'),
        net: tiNet, sa, marks: [], label: U([m.wb * 0.5, m.hl * 0.4]), fs: 3.6,
        textos: [{ p: G2.add(midTop, [0, 7]), t: t('txt.abertura_bolsa'), s: 2.8 }],
        nota: lado === 'ambos' ? t('nota.bolsa_ambos') : t('nota.bolsa_lado', { lado: ladoTxt(lado) })
      }));
    }

    // 4 — base da frente (na dobra ao centro)
    const gore = 1, Lf = v.sob_peito / 4, sideH = Math.max(v.altura_lateral - m.hl * 0.7, 3);
    const hb0 = v.base_frente + m.s;
    const x0 = gore, x1 = gore + m.wb;
    const topo = G2.path([x0, hb0], [{ c: [[x0 + m.wb * 0.3, hb0 - m.s], [x0 + m.wb * 0.75, hb0 - m.s], [x1, hb0 + 0.6]] }], 40);
    const bfUp = [[0, 0], [Lf, 0], [Lf, sideH + 0.6 + hb0 - m.s * 0.4]].concat(topo.slice().reverse(), [[0, hb0]]);
    pieces.push(G2.finishPiece({
      id: 'base-frente', nome: t('pc.base_frente'), qty: 2, material: t('mat.jersey_forro'),
      net: bfUp.map(U), sa, join: 'miter', fold: { a: U([0, 0]), b: U([0, hb0]) },
      notches: [U([x0, hb0]), U([x1, hb0 + 0.6])],
      grain: { a: U([Lf * 0.3, hb0 * 0.12]), b: U([Lf * 0.8, hb0 * 0.12]) },
      label: U([Lf * 0.5, hb0 * 0.32]), fs: 3.4, nota: t('nota.dobra')
    }));

    // 5 — costas (na dobra ao centro), com folga negativa
    const Lb = v.sob_peito / 4 * (1 - v.folga / 100), hc = v.altura_costas, hs = v.altura_lateral;
    const topoC = G2.path([0, hc], [{ c: [[Lb * 0.45, hc], [Lb * 0.75, hs * 0.95], [Lb, hs]] }], 40);
    const cosUp = [[0, 0], [Lb, 0]].concat(topoC.slice().reverse());
    const alcaPt = topoC[Math.round(topoC.length * 0.42)];
    pieces.push(G2.finishPiece({
      id: 'costas', nome: t('pc.costas'), qty: 2, material: t('mat.jersey_powernet'),
      net: cosUp.map(U), sa, join: 'miter', fold: { a: U([0, 0]), b: U([0, hc]) },
      notches: [U(alcaPt)],
      grain: { a: U([Lb * 0.25, hc * 0.4]), b: U([Lb * 0.75, hc * 0.4]) },
      label: U([Lb * 0.5, hc * 0.7]), fs: 3.6, nota: t('nota.costas', { pct: v.folga })
    }));
    return pieces;
  }

  M.push({
    id: 'soutien-pos-mastectomia',
    nome: 'mod.soutien',
    descricao: 'mod.soutien.desc',
    estado: 'exp',
    presets: PRESETS,
    params: [
      { id: 'tamanho', tipo: 'preset', def: '40', opcoes: Object.keys(PRESETS), grupo: 'g.medidas' },
      { id: 'peito', tipo: 'num', def: 92, min: 70, max: 140, step: 1, un: 'cm', grupo: 'g.medidas' },
      { id: 'sob_peito', tipo: 'num', def: 78, min: 60, max: 130, step: 1, un: 'cm', grupo: 'g.medidas' },
      { id: 'lado', tipo: 'sel', def: 'esq', opcoes: ['nenhum', 'esq', 'dir', 'ambos'], grupo: 'g.adaptacao' },
      { id: 'subida', tipo: 'num', def: 2, min: 0, max: 6, step: 0.5, un: 'cm', grupo: 'g.adaptacao' },
      { id: 'altura_lateral', tipo: 'num', def: 11, min: 7, max: 18, step: 0.5, un: 'cm', grupo: 'g.adaptacao' },
      { id: 'projecao', tipo: 'num', def: 1, min: 0.5, max: 1.5, step: 0.05, un: '×', grupo: 'g.adaptacao' },
      { id: 'altura_costas', tipo: 'num', def: 6, min: 3, max: 14, step: 0.5, un: 'cm', grupo: 'g.corpo' },
      { id: 'base_frente', tipo: 'num', def: 3, min: 1.5, max: 8, step: 0.5, un: 'cm', grupo: 'g.corpo' },
      { id: 'alca_l', tipo: 'num', def: 2, min: 1, max: 4, step: 0.5, un: 'cm', grupo: 'g.corpo' },
      { id: 'folga', tipo: 'num', def: 8, min: 0, max: 20, step: 1, un: '%', grupo: 'g.corpo' },
      { id: 'margem', tipo: 'num', def: 0.8, min: 0, max: 1.5, step: 0.1, un: 'cm', grupo: 'g.costura' }
    ],
    build
  });
})(typeof window !== 'undefined' ? window : globalThis);
