/* ABRI · exportação: SVG, PDF em tamanho real e PDF em folhas (tiling)
 * Usa jsPDF + svg2pdf.js (MIT) em vendor/. Tudo em milímetros.
 */
(function (G) {
  'use strict';
  const PAPEIS = { A4: [210, 297], A3: [297, 420], Letter: [215.9, 279.4] };

  function svgEl(svgString) {
    const doc = new DOMParser().parseFromString(svgString, 'image/svg+xml');
    const el = doc.documentElement;
    let box = document.getElementById('abri-svg-tmp');
    if (!box) {
      box = document.createElement('div');
      box.id = 'abri-svg-tmp';
      box.style.cssText = 'position:absolute;left:-99999px;top:0;width:10px;height:10px;overflow:hidden';
      document.body.appendChild(box);
    }
    box.innerHTML = '';
    const node = document.importNode(el, true);
    box.appendChild(node);
    return node;
  }
  function novoPDF(w, h) {
    const { jsPDF } = G.jspdf;
    return new jsPDF({ unit: 'mm', format: [w, h], orientation: w > h ? 'landscape' : 'portrait', compress: true });
  }
  function guardar(pdf, nome) { pdf.save(nome); }

  // ---------- grelha de folhas ----------
  function grelha(W, H, o) {
    const p = PAPEIS[o.papel] || PAPEIS.A4;
    const calc = (pw, ph) => {
      const ax = pw - 2 * o.margem, ay = ph - 2 * o.margem;
      const sx = ax - o.sobrepor, sy = ay - o.sobrepor;
      const cols = Math.max(1, Math.ceil((W - o.sobrepor) / sx));
      const rows = Math.max(1, Math.ceil((H - o.sobrepor) / sy));
      const tiles = [];
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const x0 = c * sx, y0 = r * sy;
        const vazio = o.formas && G.ABRI_GEOM ? !G.ABRI_GEOM.tocaRect(o.formas, x0, y0, x0 + ax, y0 + ay)
          : o.caixas ? !o.caixas.some(b => b.x1 > x0 && b.x0 < x0 + ax && b.y1 > y0 && b.y0 < y0 + ay) : false;
        tiles.push({ c, r, x0, y0, vazio, nome: String.fromCharCode(65 + (c % 26)) + (c >= 26 ? Math.floor(c / 26) : '') + (r + 1) });
      }
      const usadas = tiles.filter(t => !(o.saltarVazias && t.vazio)).length;
      return { pw, ph, ax, ay, sx, sy, cols, rows, tiles, usadas };
    };
    const retrato = calc(p[0], p[1]), paisagem = calc(p[1], p[0]);
    if (o.orient === 'retrato') return retrato;
    if (o.orient === 'paisagem') return paisagem;
    return paisagem.usadas < retrato.usadas ? paisagem : retrato;
  }

  // ---------- PDF em tamanho real ----------
  async function pdfInteiro(svgString, W, H, nome, meta) {
    const pdf = novoPDF(W, H);
    if (meta) pdf.setProperties({ title: meta.titulo || 'ABRI', subject: meta.desc || '', creator: 'abri.buinho.pt' });
    await pdf.svg(svgEl(svgString), { x: 0, y: 0, width: W, height: H });
    guardar(pdf, nome);
  }

  // ---------- PDF em folhas ----------
  async function pdfFolhas(svgString, W, H, nome, o) {
    const t = o.t, g = grelha(W, H, o);
    const el = svgEl(svgString);
    const pdf = novoPDF(g.pw, g.ph);
    pdf.setProperties({ title: (o.titulo || 'ABRI') + ' — ' + o.papel, creator: 'abri.buinho.pt' });
    const m = o.margem;
    const ativas = g.tiles.filter(x => !(o.saltarVazias && x.vazio));

    // 1) folha-mapa
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(16); pdf.setTextColor(35, 100, 255);
    pdf.text(o.titulo || 'ABRI', m + 2, m + 10);
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9.5); pdf.setTextColor(40, 40, 40);
    const info = [
      t('ex.mapa.folhas', { n: ativas.length, papel: o.papel, cols: g.cols, rows: g.rows }),
      t('ex.mapa.total', { w: (W / 10).toFixed(1), h: (H / 10).toFixed(1) }),
      t('ex.mapa.passo1'), t('ex.mapa.passo2', { mm: o.sobrepor }), t('ex.mapa.passo3'), t('ex.mapa.passo4')
    ];
    let yy = m + 18;
    info.forEach(s => { const L = pdf.splitTextToSize(s, g.pw - 2 * m - 4); pdf.text(L, m + 2, yy); yy += L.length * 4.6 + 1; });
    // miniatura
    const boxW = g.pw - 2 * m - 4, boxH = g.ph - yy - m - 6 - 62;
    const k = Math.min(boxW / W, boxH / H), mw = W * k, mh = H * k;
    const mx = m + 2 + (boxW - mw) / 2, my = yy + 4;
    await pdf.svg(el, { x: mx, y: my, width: mw, height: mh });
    pdf.setLineWidth(0.25);
    g.tiles.forEach(tl => {
      const x = mx + tl.x0 * k, y = my + tl.y0 * k, w = Math.min(g.ax, W - tl.x0) * k, h = Math.min(g.ay, H - tl.y0) * k;
      const skip = o.saltarVazias && tl.vazio;
      pdf.setDrawColor(skip ? 190 : 35, skip ? 190 : 100, skip ? 190 : 255);
      pdf.rect(x, y, w, h);
      pdf.setFontSize(Math.max(6, Math.min(14, g.ax * k * 0.18)));
      pdf.setTextColor(skip ? 170 : 35, skip ? 170 : 100, skip ? 170 : 255);
      pdf.text(skip ? '—' : tl.nome, x + 1.5, y + 5);
    });

    // quadrado de teste em tamanho real + legenda (a página do mapa também se imprime a 100 %)
    const qy = g.ph - m - 54;
    pdf.setDrawColor(17, 17, 17); pdf.setLineWidth(0.35); pdf.setLineDashPattern([], 0);
    pdf.rect(m + 2, qy, 50, 50);
    pdf.setFontSize(9); pdf.setTextColor(17, 17, 17);
    pdf.text('5 × 5 cm', m + 27, qy + 26, { align: 'center' });
    pdf.setFontSize(8.5); pdf.setTextColor(60, 60, 60);
    let ly = qy + 4;
    (o.legenda || []).forEach(sx => { const L = pdf.splitTextToSize(sx, g.pw - 2 * m - 62); pdf.text(L, m + 58, ly); ly += L.length * 4 + 1.5; });

    // 2) folhas
    for (let i = 0; i < ativas.length; i++) {
      const tl = ativas[i];
      pdf.addPage([g.pw, g.ph], g.pw > g.ph ? 'landscape' : 'portrait');
      // faixas de sobreposição (à direita e em baixo, se houver folha seguinte)
      const viz = (dc, dr) => ativas.find(x => x.c === tl.c + dc && x.r === tl.r + dr);
      const dir = viz(1, 0), bx = viz(0, 1);
      pdf.setFillColor(238, 242, 255);
      if (dir) pdf.rect(m + g.sx, m, g.ax - g.sx, g.ay, 'F');
      if (bx) pdf.rect(m, m + g.sy, g.ax, g.ay - g.sy, 'F');
      // conteúdo recortado
      pdf.saveGraphicsState();
      pdf.rect(m, m, g.ax, g.ay, null); pdf.clip(); pdf.discardPath();
      await pdf.svg(el, { x: m - tl.x0, y: m - tl.y0, width: W, height: H });
      pdf.restoreGraphicsState();
      // moldura da área útil
      pdf.setDrawColor(120, 120, 120); pdf.setLineWidth(0.2);
      pdf.rect(m, m, g.ax, g.ay);
      // linhas «alinhar aqui» (início da sobreposição)
      pdf.setLineDashPattern([2, 1.5], 0); pdf.setDrawColor(35, 100, 255);
      if (dir) pdf.line(m + g.sx, m, m + g.sx, m + g.ay);
      if (bx) pdf.line(m, m + g.sy, m + g.ax, m + g.sy);
      pdf.setLineDashPattern([], 0);
      // marcas de registo: círculos nas faixas partilhadas (mesmas coordenadas globais nas duas folhas)
      pdf.setDrawColor(255, 80, 80); pdf.setLineWidth(0.3);
      const reg = (gx, gy) => {
        const x = m + gx - tl.x0, y = m + gy - tl.y0;
        if (x < m || x > m + g.ax || y < m || y > m + g.ay) return;
        pdf.circle(x, y, 2.2); pdf.line(x - 3.5, y, x + 3.5, y); pdf.line(x, y - 3.5, x, y + 3.5);
      };
      for (let c = 0; c < g.cols - 1; c++) for (let r = 0; r < g.rows; r++) {
        const gx = (c + 1) * g.sx + o.sobrepor / 2;
        reg(gx, r * g.sy + g.ay * 0.25); reg(gx, r * g.sy + g.ay * 0.75);
      }
      for (let r = 0; r < g.rows - 1; r++) for (let c = 0; c < g.cols; c++) {
        const gy = (r + 1) * g.sy + o.sobrepor / 2;
        reg(c * g.sx + g.ax * 0.25, gy); reg(c * g.sx + g.ax * 0.75, gy);
      }
      // etiquetas na margem
      pdf.setFont('helvetica', 'bold'); pdf.setFontSize(11); pdf.setTextColor(35, 100, 255);
      pdf.text(tl.nome, m, m - 2.2);
      pdf.setFont('helvetica', 'normal'); pdf.setFontSize(7.5); pdf.setTextColor(90, 90, 90);
      pdf.text(t('ex.folha', { i: i + 1, n: ativas.length, col: tl.nome.replace(/\d+$/, ''), lin: tl.r + 1 }) + ' · ' + (o.titulo || 'ABRI'), m + 9, m - 2.4);
      if (dir) pdf.text(t('ex.junta', { f: dir.nome }), g.pw - m, m - 2.4, { align: 'right' });
      if (bx) pdf.text(t('ex.junta_baixo', { f: bx.nome }), m, g.ph - m + 4.5);
      pdf.text('abri.buinho.pt · 100 %', g.pw - m, g.ph - m + 4.5, { align: 'right' });
    }
    guardar(pdf, nome);
    return { folhas: ativas.length };
  }

  G.ABRI_EXPORT = { PAPEIS, grelha, pdfInteiro, pdfFolhas };
})(window);
