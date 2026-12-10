# Alimentadores de Joao Monlevade

Mapa estatico (Leaflet) da rede de media tensao dos alimentadores JMLT306 a 311,
JMLT314 a 316 e NERU12 (CEMIG-D, BDGD 2025-12-31).

- Cada alimentador tem uma cor; zoom livre; mapa base ou satelite.
- Toda chave (aberta ou fechada) e manobravel com um clique.
- [ R ] religador ou disjuntor, (TF) transformador, RT regulador, CB capacitor.
- Chave fechada: tudo energizado fica em linha grossa. Chave aberta: o lado
  alimentado fica grosso e o lado sem alimentacao fica cinza fino.
- Baixa tensao e cargas nao aparecem. Postes de passagem sao fundidos; ficam so
  os de ramificacao ou com equipamento.

## Reproduzir

```
python scripts/extrair_bdgd.py CAMINHO\\Cemig-D_4950_....gdb   # le a BDGD (lento, ~2 min)
python scripts/construir_rede.py                               # gera docs/dados/rede.json
python scripts/tabela_chaves_na.py                             # gera docs/dados/chaves_na.csv
cd docs && python -m http.server 8765                          # abre http://localhost:8765
```

Dependencias: pandas, pyogrio, geopandas. Para o GitHub Pages, publique a pasta
`docs` da branch `main`.

## Limitacoes
- O dicionario oficial de TIP_UNID nao foi localizado; o tipo de chave (religador,
  seccionadora, fusivel, disjuntor) e inferido (tabela em `construir_rede.py`).
  O popup mostra o codigo BDGD para conferencia.
- A origem de cada alimentador (barra da SE e disjuntor) e inferida por posicao.
- Reguladores sao ligados aos nos de linha a ate 5 m (a BDGD nao traz o no).
