# Alimentadores CEMIG-D: João Monlevade, Santa Bárbara e Barão de Cocais

Mapa estático da rede de média tensão de 22 alimentadores da CEMIG-D, feito a partir da BDGD
(ANEEL, base de 2025-12-31). Roda no navegador, sem servidor, e é publicado pelo GitHub Pages.

Site: https://nilberthsouza.github.io/jm_rede/

![Visão geral](img/01-visao-geral.png)

## O que o mapa mostra

- 22 alimentadores em 6 subestações (Barão de Cocais 1 e 4, Caeté, João Monlevade 3, Nova Era 1 e Usina Peti),
  cada alimentador com a sua cor, agrupados por subestação no painel.
- Todas as 10.958 chaves cadastradas, com um símbolo para cada tipo. Cada uma pode ser aberta ou fechada com um clique.
- Transformadores de distribuição `(TF)`, reguladores `RT` e bancos de capacitores `CB`.
- Polígonos com nome sobre as subestações e sobre pontos de interesse.
- Somente média tensão. A baixa tensão e as cargas não são modeladas, e não há fluxo de potência.
- Os postes de passagem não aparecem. Ficam só os de ramificação, de equipamento ou de fronteira entre alimentadores.

## Como usar

No painel lateral:

- Marcar e desmarcar alimentadores um a um, por subestação ou todos de uma vez (botões Marcar todos e Desmarcar todos).
- Estado normal restaura as posições cadastradas das chaves. Fechar todas fecha todas as chaves.
- A lista de chaves normalmente abertas (NA) que interligam alimentadores diferentes dá zoom ao clicar.
- A lista de locais dá zoom no polígono escolhido.
- O botão Painel oculta e exibe a barra lateral.

No mapa:

- Clique numa chave para manobrar. Passando o mouse aparecem tipo, código da BDGD, fases, corrente, elo fusível e estado.
- No celular o primeiro toque mostra os dados da chave e o segundo toque manobra.
- Linha grossa e colorida é rede energizada. Linha cinza e fina é rede sem alimentação.

### Manobra de chaves

A energização é recalculada a cada manobra, a partir da barra de cada subestação. Abrindo a seccionadora de saída do
JMLT309, o alimentador inteiro fica cinza. Quando uma chave aberta separa trechos, o lado alimentado continua em
negrito e o outro fica em cinza.

| Estado normal | Seccionadora de saída do JMLT309 aberta |
|---|---|
| ![antes](img/03-manobra-antes.png) | ![depois](img/04-manobra-depois.png) |

### Símbolos das chaves

Fechada é escura e preenchida, aberta é vazada e vermelha. Os nomes seguem o Manual de Instruções da BDGD.

| Símbolo | Tipo (TIP_UNID) |
|---|---|
| `[ R ]` | Religador (32) |
| `[ D ]` | Disjuntor (29) |
| retângulo com traço | Chave fusível (22) |
| retângulo `FR` | Chave fusível religadora (27) |
| lâmina com dois pivôs | Chave faca (19) |
| círculo `G` | Chave a gás (16) |
| losango `3` e `1` | Seccionadora tripolar e unipolar de subestação (33 e 34) |
| triângulo `S` | Seccionalizador monofásico (36) |

![Subestação João Monlevade 3](img/02-subestacao-jm3.png)

### Locais

Subestações vêm da camada SUB da BDGD. Os demais polígonos vêm do OpenStreetMap: UFOP - ICEA, GRAAL (restaurante Graal
Cinco Estrelas, na BR-381), Hiper Comercial, UEMG, ArcelorMittal, Mina Gongo Soco (a cava) e Gerdau. A PCH Peti usa o
contorno da subestação da usina, da BDGD.

![João Monlevade](img/05-locais-jm.png)

| Gerdau, Barão de Cocais | Mina Gongo Soco |
|---|---|
| ![Gerdau](img/06-gerdau.png) | ![Gongo Soco](img/07-gongo-soco.png) |

![PCH Peti](img/08-peti.png)

### Celular

O painel vira uma gaveta e o mapa ocupa a tela toda.

<img src="img/09-celular.png" width="260" alt="Versão para celular">

### Links com vista e manobra

- `#lat,lng,zoom` abre numa posição, por exemplo `#-19.8076,-43.1926,17`.
- `?painel=0` inicia com o painel oculto.
- `?abrir=ID1,ID2` inicia com essas chaves abertas, usando o código `COD_ID` da BDGD.

## Dados

- Fonte: BDGD da CEMIG-D (ANEEL), base 2025-12-31. Não está no repositório (arquivos de vários gigabytes).
- Alimentadores: os que atendem os municípios de João Monlevade (3136207), Santa Bárbara (3157203) e Barão de Cocais
  (3105400), obtidos pelas unidades consumidoras. Lista em `scripts/alimentadores.json`.
- Camadas usadas: CTMT, SSDMT, UNSEMT, UNTRMT, UNREMT, UNCRMT e SUB.
- Saídas versionadas: `docs/dados/rede.json` (rede simplificada), `docs/dados/lugares.json` (polígonos) e
  `docs/dados/chaves_na.csv` (chaves normalmente abertas e os alimentadores de cada lado).
- Polígonos do OpenStreetMap em `data/osm/` (licença ODbL).

## Reproduzir

```
python scripts/extrair_bdgd.py CAMINHO\Cemig-D_4950_....gdb   # lê a BDGD filtrada (alguns minutos)
python scripts/construir_rede.py                              # gera docs/dados/rede.json
python scripts/construir_lugares.py                           # gera docs/dados/lugares.json
python scripts/tabela_chaves_na.py                            # gera docs/dados/chaves_na.csv
cd docs && python -m http.server 8765                         # abre http://localhost:8765
```

Dependências: pandas, pyogrio, geopandas e shapely. O GitHub Pages publica a pasta `docs` da branch `main`.

## Limitações

- A origem de cada alimentador (barra da subestação e disjuntor de saída) é inferida pela posição, porque a BDGD não
  traz o nó de partida.
- Os reguladores são ligados aos nós de linha a até 5 m, pelo mesmo motivo.
- Três trechos grandes (BCSQ417, UHPT14 e UHPT15) ficam isolados do resto por chaves abertas. Eles são normalmente
  alimentados por alimentadores fora deste conjunto, e o mapa assume essa alimentação externa no estado normal.
- Em 2% ou menos da rede ainda sobram pontas sem alimentação por falhas de conectividade do cadastro.
- Não há a PCH Rio Piracicaba nem a SE João Monlevade 2: não existem na BDGD nem no OpenStreetMap com esses nomes.
- Os contornos do OpenStreetMap vêm do Nominatim e podem ser mais simples que os do mapa completo.
