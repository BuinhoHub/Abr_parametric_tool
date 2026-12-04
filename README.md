# ABRI · ferramenta de moldes paramétricos

Protótipo da **A4 — Parametric Design Tool** do projeto ABRI (Erasmus+ KA210-ADU, 8 Fablab Drôme + Buinho).
Gera moldes de conforto pós-cirúrgico a partir de medidas e exporta **SVG em milímetros reais**, para imprimir
em papel ou cortar a laser no FabLab. Interface PT / FR / EN.

- **Destino previsto:** `https://abri.buinho.pt` (GitHub Pages do repo `BuinhoHub/Abr_parametric_tool`, como o `nico.buinho.pt`).
- **Estado:** protótipo para testar com a equipa (1 Dez 2026). Medidas por defeito **provisórias** — por validar
  com o clube de costura de Messejana, a Marion, o 8 Fablab e a LPCC/equipas clínicas.
- **Sem build:** HTML + JS estático. Abrir `index.html` no browser chega.

## Modelos

| Modelo | Ficheiro | Estado | Peças |
|---|---|---|---|
| Almofada-coração (axila) | `js/modelos/almofada-coracao.js` | protótipo | coração ×2, bolso ×2 (opc.), alça (opc.) |
| Soutien pós-mastectomia (bralette com bolsa para prótese) | `js/modelos/soutien-pos-mastectomia.js` | experimental | taça inferior ×2, taça superior (assimétrica no lado operado), bolsa powernet, base da frente (dobra), costas (dobra) |

Parâmetros principais — **almofada:** largura, altura, profundidade da fenda, forma dos lóbulos e do bico, margem,
abertura para virar/encher, meia peça na dobra, graduação P/M/G encaixada. **Soutien:** peito, sob peito (tabela EU
34–52 como ponto de partida), lado da bolsa (esq./dir./ambos/nenhum), subida do decote só no lado operado, altura
lateral (cava, para cobrir cicatrizes), volume da taça, altura das costas e da base, largura da alça, folga negativa, margem.

## Saídas

- **Molde em papel:** corte (contínuo), costura (tracejado), piques, fio/sentido elástico, dobra, textos, legenda e
  quadrado de teste 5 × 5 cm. Imprimir a 100 %.
- **Laser — só corte:** contorno a vermelho `#FF0000`, traço 0,01 mm, sem texto.
- **Laser — corte + marcas:** corte a vermelho + piques/marcas a azul `#0000FF` (gravar/marcar a baixa potência).
- Em modo laser as peças «na dobra» saem **desdobradas** (o laser corta uma camada).
- **Exportar** (barra por cima da pré-visualização): **SVG**, **PDF tamanho real** (uma página do tamanho do molde,
  para plotter/reprografia) e **PDF em folhas** (tiling).
- **Tiling:** papel A4 / A3 / Letter, orientação automática (escolhe a que gasta menos folhas), sobreposição e margem
  da impressora configuráveis, salta folhas vazias. 1.ª página = mapa de montagem com a grelha e instruções; cada folha
  tem coordenada (A1, B1…), faixa de sobreposição azul clara, linha tracejada «alinhar aqui», alvos vermelhos de
  registo iguais nas duas folhas vizinhas e indicação das folhas que juntam à direita e em baixo. Opção «ver folhas
  na pré-visualização». Nas folhas só vão as peças: o quadrado de teste 5 × 5 cm e a legenda ficam no mapa (também impresso a 100 %), e uma folha só sai se a forma real de uma peça lhe tocar (não basta o rectângulo envolvente). Escala verificada: o quadrado mede 50,0 mm no PDF.
- As peças dispõem-se por filas até à **largura útil da mesa** (por defeito 600 mm).
- O URL guarda a configuração (`#m=…&largura=…`): copiar o link para partilhar um molde com colegas.

## Como acrescentar um modelo (ex.: cuecas menstruais, protetor de cinto de segurança)

Criar `js/modelos/<id>.js` e incluí-lo no `index.html`. O ficheiro regista-se em `ABRI_MODELOS`:

```js
ABRI_MODELOS.push({
  id: 'meu-modelo', nome: 'mod.chave', descricao: 'mod.chave.desc', estado: 'proto',
  presets: { P: {...}, M: {...} },
  params: [ { id: 'largura', tipo: 'num', def: 30, min: 10, max: 60, step: 0.5, un: 'cm', grupo: 'g.forma' }, ... ],
  build(v, t) { // v = valores (cm), t = tradução
    // devolver peças com a LINHA DE COSTURA em mm (y para baixo); a margem e o corte são calculados
    return [ ABRI_GEOM.finishPiece({ id, nome: t('pc.x'), qty, material, net: [[x,y],...], sa: v.margem*10,
             fold: {a, b}, notches: [[x,y]], marks: [{a,b}], grain: {a,b}, nota }) ];
  }
});
```

Textos novos em `js/i18n.js` (PT/FR/EN). Tipos de parâmetro: `num`, `bool`, `sel`, `preset`; `se: 'outroParam'` mostra
o campo só quando esse booleano está ligado. O motor (`js/geom.js`) trata de margem (offset Clipper), dobra,
desdobrar para laser, piques, disposição e SVG.

## Referências consultadas (pasta da Marion, Drive · ACREDITAÇÃO JUVENTUDE 2022-2027/2026-27/YOUTH WORKERS/Parametric design)

Usadas **só** para convenções e ordens de grandeza — nenhuma geometria copiada (vários são «uso privado»):
Moda/Stitch Pink «Heart Post-Surgery Pillow» (≈ 40 cm, margem 1/2", abertura 3", bolso e alça opcionais);
Artesane «Le soutien-gorge Octobre Rose» (tabela 32–52, margem 0,8 cm, jersey + powernet, versão com bolsas);
Bella Moda «Brasier Yolanda» (taça superior/inferior, base, costas, piques); Coral+Co. e Seamwork (graduação
encaixada, quadrado de teste, A0/A4, sentido do estiramento).

## Por validar (antes de passar de protótipo)

1. Medidas da almofada com as mulheres do clube e a LPCC (a Liga tem um molde próprio? que tamanhos?).
2. Fórmulas do soutien: provas em tecido com a Marion → calibrar `medidas()` (largura da taça, alturas, bojo).
3. Prótese: dimensões típicas das próteses de espuma/silicone para dimensionar a bolsa.
4. Área útil e potência do laser do FabLab para tecido (CO2): confirmar a largura da mesa por defeito.
5. Licença (proposta: código MIT, moldes CC BY-SA) — decisão do Carlos/8 Fablab.

## Dependências

`vendor/clipper.js` — Clipper 6.4.2 (Angus Johnson, Boost Software License); `vendor/jspdf.umd.min.js` — jsPDF 2.5.2 (MIT); `vendor/svg2pdf.umd.min.js` — svg2pdf.js 2.2.4 (MIT). Fonte Asap (OFL). Logótipo UE oficial.
