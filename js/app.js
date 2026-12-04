/* ABRI · interface */
(function () {
  'use strict';
  const MODELOS = window.ABRI_MODELOS, GEO = window.ABRI_GEOM, DIC = window.ABRI_I18N;
  const MODOS = ['molde', 'laser', 'laser+marcas'];
  const $ = s => document.querySelector(s);

  const st = { lang: 'pt', modelo: MODELOS[0].id, modo: 'molde', mesa: 600, v: {} };
  MODELOS.forEach(m => { st.v[m.id] = defaults(m); });
  function defaults(m) { const o = {}; m.params.forEach(p => { o[p.id] = p.def; }); return o; }
  let t = window.abriT(st.lang);
  const has = k => k in DIC.pt;
  const mod = () => MODELOS.find(m => m.id === st.modelo);

  // ---- estado no URL (para partilhar uma configuração com colegas) ----
  function lerHash() {
    const h = new URLSearchParams(location.hash.slice(1));
    if (h.get('lang') && DIC[h.get('lang')]) st.lang = h.get('lang');
    if (h.get('m') && MODELOS.some(m => m.id === h.get('m'))) st.modelo = h.get('m');
    if (MODOS.includes(h.get('saida'))) st.modo = h.get('saida');
    if (+h.get('mesa')) st.mesa = +h.get('mesa');
    const m = mod();
    m.params.forEach(p => {
      if (!h.has(p.id)) return;
      const raw = h.get(p.id);
      st.v[m.id][p.id] = p.tipo === 'num' ? +raw : p.tipo === 'bool' ? raw === '1' : raw;
    });
  }
  function escreverHash() {
    const h = new URLSearchParams();
    h.set('m', st.modelo); h.set('saida', st.modo); h.set('lang', st.lang); h.set('mesa', st.mesa);
    const m = mod();
    m.params.forEach(p => { const x = st.v[m.id][p.id]; h.set(p.id, p.tipo === 'bool' ? (x ? '1' : '0') : x); });
    history.replaceState(null, '', '#' + h.toString());
  }

  // ---- construção da interface ----
  function textos() {
    document.documentElement.lang = st.lang;
    document.querySelectorAll('[data-t]').forEach(el => { el.textContent = t(el.dataset.t); });
    document.title = t('app.titulo');
    document.querySelectorAll('.linguas button').forEach(b => b.classList.toggle('on', b.dataset.lang === st.lang));
  }
  function uiModelos() {
    const box = $('#modelos'); box.innerHTML = '';
    MODELOS.forEach(m => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = m.id === st.modelo ? 'on' : '';
      b.innerHTML = `<span>${t(m.nome)}</span><span class="etq ${m.estado}">${t('estado.' + m.estado)}</span>`;
      b.onclick = () => { st.modelo = m.id; construir(); };
      box.appendChild(b);
    });
    $('#mod-desc').textContent = t(mod().descricao);
  }
  function uiModos() {
    const box = $('#modos'); box.innerHTML = '';
    MODOS.forEach(k => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = k === st.modo ? 'on' : '';
      b.textContent = t('modo.' + k);
      b.onclick = () => { st.modo = k; uiModos(); render(); };
      box.appendChild(b);
    });
    $('#modo-desc').textContent = t('modo.' + st.modo + '.d');
  }
  function uiParams() {
    const m = mod(), v = st.v[m.id], form = $('#params');
    form.innerHTML = '';
    const grupos = {};
    m.params.forEach(p => {
      if (!grupos[p.grupo]) {
        const fs = document.createElement('fieldset');
        fs.innerHTML = `<legend>${t(p.grupo)}</legend>`;
        form.appendChild(fs); grupos[p.grupo] = fs;
      }
      const fs = grupos[p.grupo];
      const row = document.createElement('div');
      row.className = 'campo' + (p.tipo === 'preset' ? ' preset' : ''); row.dataset.id = p.id;
      const ajuda = has('h.' + p.id) ? `<small>${t('h.' + p.id)}</small>` : (p.tipo === 'preset' && has('h.tamanho_s') && m.id.startsWith('soutien') ? `<small>${t('h.tamanho_s')}</small>` : '');
      if (p.tipo === 'preset') {
        row.innerHTML = `<span>${t('p.' + p.id)}</span><span class="pres">${p.opcoes.map(o => `<button type="button" data-o="${o}">${o}</button>`).join('')}</span>${ajuda}`;
        row.querySelectorAll('button').forEach(b => b.onclick = () => {
          v[p.id] = b.dataset.o; Object.assign(v, m.presets[b.dataset.o]); uiParams(); render();
        });
      } else if (p.tipo === 'num') {
        row.innerHTML = `<span>${t('p.' + p.id)}</span><span class="ctl"><input type="number" min="${p.min}" max="${p.max}" step="${p.step}" value="${v[p.id]}"><em>${p.un || ''}</em></span><input type="range" min="${p.min}" max="${p.max}" step="${p.step}" value="${v[p.id]}">${ajuda}`;
        const [n, r] = row.querySelectorAll('input');
        const set = x => {
          x = Math.min(p.max, Math.max(p.min, +x));
          if (isNaN(x)) return;
          v[p.id] = x; n.value = x; r.value = x; marcarPreset(); render();
        };
        n.onchange = () => set(n.value); r.oninput = () => set(r.value);
      } else if (p.tipo === 'bool') {
        row.innerHTML = `<span>${t('p.' + p.id)}</span><span class="ctl"><input type="checkbox" ${v[p.id] ? 'checked' : ''}></span>${ajuda}`;
        row.querySelector('input').onchange = e => { v[p.id] = e.target.checked; visibilidade(); render(); };
      } else if (p.tipo === 'sel') {
        row.innerHTML = `<span>${t('p.' + p.id)}</span><span class="ctl"><select>${p.opcoes.map(o => `<option value="${o}" ${o === v[p.id] ? 'selected' : ''}>${t('lado.' + o)}</option>`).join('')}</select></span>${ajuda}`;
        row.querySelector('select').onchange = e => { v[p.id] = e.target.value; render(); };
      }
      fs.appendChild(row);
    });
    visibilidade(); marcarPreset();
  }
  function marcarPreset() {
    const m = mod(), v = st.v[m.id], p = m.params.find(x => x.tipo === 'preset');
    if (!p) return;
    const row = document.querySelector(`.campo[data-id="${p.id}"]`);
    const igual = k => Object.keys(m.presets[k]).every(c => Math.abs(m.presets[k][c] - v[c]) < 1e-9);
    row.querySelectorAll('button').forEach(b => b.classList.toggle('on', igual(b.dataset.o)));
  }
  function visibilidade() {
    const m = mod(), v = st.v[m.id];
    m.params.forEach(p => { if (p.se) document.querySelector(`.campo[data-id="${p.id}"]`).classList.toggle('oculto', !v[p.se]); });
  }

  // ---- geração ----
  let ultimo = null, pend = false;
  function gerar(extra) {
    const m = mod(), v = st.v[m.id];
    let pieces = m.build(v, t);
    if (st.modo !== 'molde') pieces = pieces.map(GEO.unfold);
    const meta = 'ABRI · ' + t(m.nome) + ' · ' + JSON.stringify(v);
    const out = GEO.toSVG(pieces, {
      modo: st.modo, larguraMesa: st.mesa, titulo: 'ABRI — ' + t(m.nome), meta, semTeste: !!(extra && extra.semTeste),
      txtDobra: t('txt.dobra'),
      textos: pc => [pc.nome, (pc.qty > 1 ? '× ' + pc.qty : '× 1') + ' · ' + pc.material],
      legenda: legenda(m, v)
    });
    return { pieces, out };
  }
  function legenda(m, v) {
    return [t(m.nome) + ' — ' + resumo(m, v), t('leg.corte'), t('leg.escala'), 'abri.buinho.pt'];
  }
  function resumo(m, v) {
    return m.params.filter(p => p.tipo === 'num' && p.un === 'cm' && !p.se).slice(0, 4).map(p => t('p.' + p.id) + ' ' + v[p.id] + ' cm').join(' · ');
  }
  function render() {
    if (pend) return; pend = true;
    requestAnimationFrame(() => {
      pend = false;
      try {
        ultimo = gerar(); folhasCache = null;
        $('#preview').className = st.modo === 'molde' ? '' : 'laser';
        $('#preview').innerHTML = ultimo.out.svg.replace(/^<\?xml[^>]*>\s*/, '');
        $('#total').textContent = t('ui.total') + ': ' + (ultimo.out.w / 10).toFixed(1) + ' × ' + (ultimo.out.h / 10).toFixed(1) + ' cm';
        const tb = $('#tabela tbody'); tb.innerHTML = '';
        ultimo.pieces.forEach(pc => {
          const b = GEO.bbox([pc.cut]);
          const tr = document.createElement('tr');
          tr.innerHTML = `<td><strong>${pc.nome}</strong></td><td class="num">${pc.qty}</td><td>${pc.material}</td><td class="num">${(b.w / 10).toFixed(1)} × ${(b.h / 10).toFixed(1)} cm</td><td>${pc.nota || ''}</td>`;
          tb.appendChild(tr);
        });
        contarFolhas();
        escreverHash();
      } catch (e) {
        console.error(e);
        $('#preview').textContent = 'Erro: ' + e.message;
      }
    });
  }
  function nomeBase() {
    const m = mod(), v = st.v[m.id];
    const nums = m.params.filter(p => p.tipo === 'num' && p.un === 'cm').slice(0, 2).map(p => v[p.id]).join('x');
    return `abri_${m.id}_${nums}_${st.modo.replace('+', '-')}`;
  }
  let folhasCache = null;
  function semTeste() {
    if (!folhasCache) folhasCache = gerar({ semTeste: true }).out;
    return folhasCache;
  }
  function optsFolhas() {
    const f = semTeste();
    return {
      papel: $('#papel').value, orient: $('#orient').value,
      sobrepor: Math.max(0, +$('#sobrepor').value || 0), margem: Math.max(3, +$('#margemImp').value || 10),
      saltarVazias: $('#saltar').checked, caixas: f.caixas, formas: f.formas,
      legenda: legenda(mod(), st.v[mod().id]),
      t, titulo: 'ABRI — ' + t(mod().nome)
    };
  }
  function contarFolhas() {
    if (!ultimo || !window.ABRI_EXPORT) return;
    const o = optsFolhas(), f = semTeste(), g = ABRI_EXPORT.grelha(f.w, f.h, o);
    $('#nfolhas').textContent = t('ex.n_folhas', { n: g.usadas });
    const svg = $('#preview svg');
    if (!svg) return;
    const velho = svg.querySelector('#grelha-folhas'); if (velho) velho.remove();
    if (!$('#verFolhas').checked) return;
    const NS = 'http://www.w3.org/2000/svg', grp = document.createElementNS(NS, 'g');
    grp.setAttribute('id', 'grelha-folhas');
    g.tiles.forEach(tl => {
      const skip = o.saltarVazias && tl.vazio;
      const r = document.createElementNS(NS, 'rect');
      r.setAttribute('x', tl.x0); r.setAttribute('y', tl.y0);
      r.setAttribute('width', Math.min(g.ax, f.w - tl.x0)); r.setAttribute('height', Math.min(g.ay, f.h - tl.y0));
      r.setAttribute('fill', skip ? 'rgba(0,0,0,0.04)' : 'rgba(35,100,255,0.04)');
      r.setAttribute('stroke', skip ? '#bbb' : '#2364ff'); r.setAttribute('stroke-width', '1px');
      r.setAttribute('vector-effect', 'non-scaling-stroke'); r.setAttribute('stroke-dasharray', '6 4');
      grp.appendChild(r);
      const tx = document.createElementNS(NS, 'text');
      tx.setAttribute('x', tl.x0 + 4); tx.setAttribute('y', tl.y0 + 14);
      tx.setAttribute('font-size', '12'); tx.setAttribute('font-family', 'Asap, sans-serif'); tx.setAttribute('font-weight', '700');
      tx.setAttribute('fill', skip ? '#aaa' : '#2364ff'); tx.textContent = skip ? '—' : tl.nome;
      grp.appendChild(tx);
    });
    svg.appendChild(grp);
  }
  async function exportarPDF(qual) {
    if (!ultimo) return;
    const btns = document.querySelectorAll('.exportar button');
    btns.forEach(b => { b.disabled = true; });
    $('#ex-estado').textContent = t('ex.a_gerar');
    try {
      const out = ultimo.out;
      if (qual === 'inteiro') {
        const nome = nomeBase() + '_tamanho-real.pdf';
        await ABRI_EXPORT.pdfInteiro(out.svg, out.w, out.h, nome, { titulo: 'ABRI — ' + t(mod().nome) });
        $('#ex-estado').textContent = t('ex.pronto', { f: nome });
      } else {
        const o = optsFolhas(), f = semTeste();
        const nome = nomeBase() + '_folhas-' + o.papel + '.pdf';
        await ABRI_EXPORT.pdfFolhas(f.svg, f.w, f.h, nome, o);
        $('#ex-estado').textContent = t('ex.pronto', { f: nome });
      }
    } catch (e) {
      console.error(e);
      $('#ex-estado').textContent = t('ex.erro', { e: e.message });
    } finally {
      btns.forEach(b => { b.disabled = false; });
    }
  }
  function baixar() {
    if (!ultimo) return;
    const nome = nomeBase() + '.svg';
    const blob = new Blob([ultimo.out.svg], { type: 'image/svg+xml' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = nome;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  function construir() { t = window.abriT(st.lang); textos(); uiModelos(); uiModos(); uiParams(); $('#mesa').value = st.mesa; render(); }

  document.querySelectorAll('.linguas button').forEach(b => b.onclick = () => { st.lang = b.dataset.lang; construir(); });
  $('#mesa').onchange = e => { st.mesa = Math.max(200, +e.target.value || 600); render(); };
  $('#baixar').onclick = baixar;
  $('#pdf1').onclick = () => exportarPDF('inteiro');
  $('#pdfFolhas').onclick = () => exportarPDF('folhas');
  ['#papel', '#orient', '#sobrepor', '#margemImp', '#saltar', '#verFolhas'].forEach(id => { $(id).onchange = contarFolhas; });
  $('#repor').onclick = () => { st.v[st.modelo] = defaults(mod()); construir(); };
  lerHash();
  construir();
})();
