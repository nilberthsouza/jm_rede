# Memoria do projeto (leia primeiro ao retomar)

Mapa estatico dos alimentadores de Joao Monlevade-MG (CEMIG-D), para GitHub Pages.

## Decisoes do usuario
- Sem OpenDSS e sem convergencia: so equipamentos, localizacao e topologia.
- Sem baixa tensao no mapa; cargas nao sao modeladas.
- Postes de passagem nao aparecem: so postes com ramificacao ou equipamento
  (religador, trafo, chave, regulador, capacitor).
- Cada alimentador tem uma cor; zoom livre.
- Toda chave (aberta ou fechada) e manobravel no mapa.
- Simbolo do religador: [ R ]. Simbolo do trafo: (TF).
- Chave fechada: a linha a montante e a jusante fica em negrito.
- Chave aberta: montante em negrito, jusante em cinza.
- Sem Claude como autor/coautor nos commits. Versionar com git a cada passo.

## Alimentadores
JMLT306 307 308 309 310 311 314 315 316 e NERU12.
Fonte: BDGD CEMIG-D 2025-12-31 em D:\BDGD (fora do repo, nao versionada).

## Estrutura
- scripts/extrair_bdgd.py: le a BDGD filtrada por CTMT -> data/raw (ignorado)
- scripts/construir_rede.py: simplifica o grafo e gera docs/dados/rede.json
- docs/: site estatico (GitHub Pages serve a pasta docs)

## Estado
Ver historico do git. Atualize esta secao ao fim de cada etapa.

## Estado (2026-12-10)
- Feito: extracao, grafo simplificado (13 mil trechos, 4753 TF, 5092 chaves, 381 NA),
  site em docs/ (manobra de chaves, energizacao por BFS), tabela chaves_na.csv
  (77 chaves NA interligam alimentadores diferentes).
- Todos os 10 alimentadores ficam 100% energizados no estado normal.
- Descoberta: regulador na SE ligava nos de varios alimentadores se o raio nao
  fosse restrito aos nos do proprio alimentador (corrigido).
- Pendente: publicar no GitHub (repo + Pages /docs) - precisa confirmacao do usuario;
  (resolvido) tipos de chave agora vem do Manual da BDGD: 32 religador, 29 disjuntor, 33/34 seccionadora de SE, 22 fusivel, 19 faca, 16 chave a gas, 36 seccionalizador monofasico.
- Publicado: https://github.com/nilberthsouza/jm_rede ; Pages https://nilberthsouza.github.io/jm_rede/ (main, /docs)

## Estado (2026-12-10, 2)
- Simbolo proprio por TIP_UNID (SVG em app.js, funcao simbolo): R, D, fusivel, fusivel religadora FR,
  faca, chave a gas G, seccionadora SE 3/1, seccionalizador S. Legenda gerada no painel.
- Locais: docs/dados/lugares.json via scripts/construir_lugares.py. SEs vem da BDGD (camada SUB:
  JM3 1726793, JM4 1574592651, Nova Era 1); UFOP-ICEA, GRAAL (Graal Cinco Estrelas, BR-381),
  Hiper Comercial, UEMG, ArcelorMittal vem do OSM (Nominatim, guardado em data/osm/).
- Pendentes: PCH Rio Piracicaba (nao achada no OSM nem na BDGD; precisa de coordenadas/nome do usuario);
  SE Joao Monlevade 2 nao existe na camada SUB da BDGD (so JM 3, 4 e 5).
- Overpass API bloqueia este IP; usar Nominatim com 1 req/s.
- Layout responsivo (<=760px): painel vira gaveta com botao Painel; religadores a partir do zoom 14; rotulos de locais so a partir do zoom 14.
- Telas de toque (pointer: coarse): 1o toque na chave mostra dados, 2o toque manobra; tocar no mapa limpa a selecao. Desktop continua com clique unico.
- Botao Painel mostra/oculta a barra lateral no desktop (classe painel-oculto) e abre a gaveta no celular. Sempre commitar e dar push ao fim de cada ajuste.

## Estado (2026-12-10, 3)
- Escopo ampliado para 22 alimentadores (JM, Santa Barbara, Barao de Cocais) em scripts/alimentadores.json;
  6 SEs; painel agrupado por SE com marcar/desmarcar todos.
- BCSQ/UHPT: barra da SE detectada tambem por poligono da SUB; 3 bolsoes (BCSQ417, UHPT14, UHPT15)
  recebem 'ext' (alimentacao externa assumida) em rede.json.
- Novos locais: Gongo Soco, Gerdau (OSM), PCH Peti (poligono da SUB Usina Peti).
- README com prints em img/ (gerados com Edge headless: --screenshot, perfil separado por captura, aguardar o arquivo).
- Extracao da BDGD: busca por municipio leva ~10 min (UCBT_tab 10M linhas); extrair_bdgd.py ~2 min.
