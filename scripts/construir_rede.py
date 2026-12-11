"""Gera docs/dados/rede.json a partir de data/raw (saida de extrair_bdgd.py).

Sem OpenDSS: so equipamentos, localizacao e topologia. A baixa tensao nao
entra. Postes de passagem (grau 2, sem equipamento) sao fundidos na polilinha;
so ficam nos de ramificacao, de equipamento, de fronteira entre alimentadores
ou de origem do alimentador.
"""
import collections, json, math, pathlib
import pandas as pd

RAW = pathlib.Path(__file__).resolve().parent.parent / "data" / "raw"
OUT = pathlib.Path(__file__).resolve().parent.parent / "docs" / "dados" / "rede.json"

CORES = ["#e6194b", "#3cb44b", "#4363d8", "#f58231", "#911eb4", "#008080", "#9a6324", "#800000",
         "#808000", "#f032e6", "#1f77b4", "#bcbd22", "#17becf", "#ff7f0e", "#7f7f7f", "#2ca02c",
         "#d62728", "#9467bd", "#8c564b", "#e377c2", "#000075", "#469990", "#aaffc3", "#fabed4"]

# TIP_UNID das unidades seccionadoras (UNSEMT): nomes do Manual de Instrucoes
# da BDGD (Anexo II, ANEEL, vigencia 01/12/2021). Codigos nao listados caem em "faca".
NOME_MANUAL = {
    "15": "Abertura de jumper", "16": "Chave a gas", "17": "Chave a oleo",
    "18": "Chave de transferencia automatica", "19": "Chave faca",
    "20": "Chave faca tripolar abertura com carga", "21": "Chave faca unipolar abertura com carga",
    "22": "Chave fusivel", "23": "Chave fusivel abertura com carga com aterramento",
    "24": "Chave fusivel abertura sem carga", "25": "Chave fusivel abertura sem carga com aterramento",
    "26": "Chave fusivel lamina", "27": "Chave fusivel religadora (tres operacoes)",
    "28": "Chave motorizada", "49": "Chave tipo tandem", "29": "Disjuntor",
    "30": "Disjuntor de interligacao de barra", "53": "Disjuntor em modulo de manobra SF6",
    "31": "Lamina desligadora", "32": "Religador", "33": "Seccionadora tripolar de subestacao",
    "34": "Seccionadora unipolar de subestacao", "47": "Seccionadora com lamina de terra",
    "48": "Seccionadora em modulo de manobra", "50": "Seccionadora com bobina de reducao de corrente CC",
    "35": "Seccionalizador", "36": "Seccionalizador monofasico", "46": "Fusivel",
}
# Familia de simbolo: religador e disjuntor usam [ R ]; fusiveis sao pontos pequenos.
FAMILIA = {"32": "religador", "29": "disjuntor", "30": "disjuntor", "53": "disjuntor", "31": "faca"}
for c in ("22", "23", "24", "25", "26", "27", "46"):
    FAMILIA[c] = "fusivel"
NOME_TIPO = {"fusivel": "Fusivel", "faca": "Seccionadora", "disjuntor": "Disjuntor", "religador": "Religador"}


def bonito(n):
    n = n.title()
    for a, b in (("Joao", "João"), ("Barao", "Barão"), ("Caete", "Caeté"), (" De ", " de "), (" Do ", " do ")):
        n = n.replace(a, b)
    return n


def norm(p):
    return p.upper().replace("#NODE", "NODE#").replace("#SEGM", "SEGM#")


def d2(a, b):
    return math.hypot((a[0] - b[0]) * 105000, (a[1] - b[1]) * 111000)


def line_coords(geom):
    pts = []
    for part in geom.geoms:
        pts.extend(part.coords)
    return [(round(x, 5), round(y, 5)) for x, y in pts]


def main():
    L = pd.read_pickle(RAW / "SSDMT.pkl"); S = pd.read_pickle(RAW / "UNSEMT.pkl")
    T = pd.read_pickle(RAW / "UNTRMT.pkl"); R = pd.read_pickle(RAW / "UNREMT.pkl")
    K = pd.read_pickle(RAW / "UNCRMT.pkl"); SUB = pd.read_pickle(RAW / "SUB_todas.pkl")
    C = pd.read_pickle(RAW / "CTMT.pkl").sort_values(["SUB", "COD_ID"]).reset_index(drop=True)
    cor = {f: CORES[i] for i, f in enumerate(C.COD_ID)}
    sub_xy = {str(r.COD_ID): (r.geometry.centroid.x, r.geometry.centroid.y) for r in SUB.itertuples()}
    sub_nome = {str(r.COD_ID): bonito(r.NOME) for r in SUB.itertuples()}

    pos = {}                      # no -> (lon, lat)
    ledges = []                   # (u, v, feeder, coords)
    for r in L.itertuples():
        u, v = norm(r.PAC_1), norm(r.PAC_2)
        c = line_coords(r.geometry)
        if len(c) < 2 or u == v:
            continue
        pos.setdefault(u, c[0]); pos.setdefault(v, c[-1])
        ledges.append((u, v, r.CTMT, c))

    # chaves: aresta entre dois nos, simbolo no ponto da chave
    sw = []
    for r in S.itertuples():
        u, v = norm(r.PAC_1), norm(r.PAC_2)
        p = (round(r.geometry.x, 5), round(r.geometry.y, 5))
        pos.setdefault(u, p); pos.setdefault(v, p)
        fuse = r.CAP_ELO.strip() not in ("0", "")
        tipo = FAMILIA.get(str(r.TIP_UNID), "faca")
        sw.append(dict(id=str(r.COD_ID), u=u, v=v, p=p, tipo=tipo, tip=str(r.TIP_UNID), nome=NOME_MANUAL.get(str(r.TIP_UNID), "Unidade seccionadora"),
                       fechada=(r.P_N_OPE == "F"), fases=r.FAS_CON, elo=r.CAP_ELO.strip(),
                       inom=r.COR_NOM.strip(), tele=int(r.TLCD), feeder=r.CTMT))

    def snap(pt):
        best, bd = None, 1e9
        for n, q in pos.items():
            d = d2(pt, q)
            if d < bd:
                best, bd = n, d
        return best if bd < 25 else None

    # transformadores por no
    trafos = collections.defaultdict(lambda: dict(n=0, kva=0.0, ids=[], feeder=None))
    for r in T.itertuples():
        n = norm(r.PAC_1)
        if n not in pos:
            pos[n] = (round(r.geometry.x, 5), round(r.geometry.y, 5))
        t = trafos[n]; t["n"] += 1; t["kva"] += float(r.POT_NOM or 0)
        t["ids"].append(str(r.COD_ID)); t["feeder"] = r.CTMT
    regs = []
    feeder_nodes = collections.defaultdict(set)
    for u, v, ff, c in ledges:
        feeder_nodes[ff].update((u, v))
    for r in R.itertuples():
        p = (round(r.geometry.x, 5), round(r.geometry.y, 5))
        hub = f"REG#{r.COD_ID}"
        pos[hub] = p
        # regulador esta em serie: une todos os nos a ate 5 m (arestas sempre fechadas, invisiveis)
        # (so nos de linha do proprio alimentador, para nao curto-circuitar a barra da SE)
        for n in feeder_nodes[r.CTMT]:
            q = pos[n]
            if d2(p, q) <= 5:
                ledges.append((hub, n, r.CTMT, [p, q]))
        regs.append(dict(id=str(r.COD_ID), n=hub, p=p, fases=r.FAS_CON, feeder=r.CTMT))
    caps = []
    for r in K.itertuples():
        caps.append(dict(id=str(r.COD_ID), n=norm(r.PAC_1), kvar=float(r.POT_NOM or 0), feeder=r.CTMT))

    # origem de cada alimentador: no de linha mais proximo da subestacao
    src = {}
    for f, sub in zip(C.COD_ID, C.SUB):
        nos = {u for u, v, ff, c in ledges if ff == f} | {v for u, v, ff, c in ledges if ff == f}
        src[f] = min(nos, key=lambda n: d2(pos[n], sub_xy[str(sub)]))

    # barra da subestacao: nos so de chave (sem linha) a ate 20 m do centroide da SE
    line_nodes = {n for u, v, ff, c in ledges for n in (u, v)}
    bus = {}
    # no de chave sem linha que esteja dentro do poligono da SE (com folga de ~15 m) ou a ate 20 m do centroide
    from shapely.geometry import Point
    sub_poly = {str(r.COD_ID): r.geometry.buffer(0.00015) for r in SUB.itertuples()}
    for sub, xy in sub_xy.items():
        for sx in sw:
            for n in (sx["u"], sx["v"]):
                if n in line_nodes:
                    continue
                if d2(pos[n], xy) <= 20 or sub_poly[sub].contains(Point(pos[n])):
                    bus[n] = sub
    sw_nodes = {n for sx in sw for n in (sx["u"], sx["v"])}
    seeds = set(bus)
    for f in src:
        if src[f] not in sw_nodes:
            seeds.add(src[f])

    # grau e fusao de postes de passagem
    adj = collections.defaultdict(list)
    for i, (u, v, f, c) in enumerate(ledges):
        adj[u].append(i); adj[v].append(i)
    # os nos finais dos reguladores so recebem adj depois de criados; ok
    equip = set(bus) | set(trafos) | {s["u"] for s in sw} | {s["v"] for s in sw} | set(src.values())
    equip |= {r["n"] for r in regs if r["n"]} | {k["n"] for k in caps}
    def keep(n):
        es = adj[n]
        if n in equip or len(es) != 2:
            return True
        return ledges[es[0]][2] != ledges[es[1]][2]
    used = set(); links = []
    for i0 in range(len(ledges)):
        if i0 in used:
            continue
        # estende nos dois sentidos ate achar no mantido
        u0, v0, f, c0 = ledges[i0]
        used.add(i0)
        chain = list(c0); a, b = u0, v0
        def extend(end, chain, forward):
            while not keep(end):
                nxt = [e for e in adj[end] if e not in used]
                if not nxt:
                    break
                e = nxt[0]; used.add(e)
                u, v, _, c = ledges[e]
                seg = list(c) if u == end else list(reversed(c))
                end2 = v if u == end else u
                if forward:
                    chain.extend(seg[1:])
                else:
                    chain[:0] = list(reversed(seg))[:-1]
                end = end2
            return end
        b = extend(b, chain, True)
        a = extend(a, chain, False)
        links.append((a, b, f, chain))

    # indices de nos finais
    idx = {}
    def ix(n):
        if n not in idx:
            idx[n] = len(idx)
        return idx[n]
    out_links = []
    for a, b, f, ch in links:
        l = dict(u=ix(a), v=ix(b), f=f, c=[[x, y] for x, y in ch])
        if a.startswith("REG#") or b.startswith("REG#"):
            l["h"] = 1   # ligacao do regulador, nao desenhar
        out_links.append(l)
    out_sw = []
    for s in sw:
        out_sw.append(dict(id=s["id"], u=ix(s["u"]), v=ix(s["v"]), p=list(s["p"]), tipo=s["tipo"],
                           tip=s["tip"], nome=s["nome"], fechada=s["fechada"], fases=s["fases"], elo=s["elo"],
                           inom=s["inom"], tele=s["tele"], f=s["feeder"]))
    out_tf = [dict(n=ix(n), p=list(pos[n]), q=t["n"], kva=round(t["kva"], 1), f=t["feeder"], ids=t["ids"])
              for n, t in trafos.items()]
    out_rg = [dict(id=r["id"], n=ix(r["n"]) if r["n"] else None, p=list(r["p"]), fases=r["fases"], f=r["feeder"]) for r in regs]
    out_cp = [dict(id=k["id"], n=ix(k["n"]), p=list(pos[k["n"]]), kvar=k["kvar"], f=k["feeder"]) for k in caps if k["n"] in pos]
    nodes = [None] * len(idx)
    for n, i in idx.items():
        nodes[i] = list(pos[n])
    data = dict(
        feeders=[dict(id=f, nome=n, cor=cor[f], src=ix(src[f]), sub=str(s), subNome=sub_nome[str(s)]) for f, n, s in zip(C.COD_ID, C.NOME, C.SUB)],
        nodes=nodes, links=out_links, switches=out_sw, trafos=out_tf, regs=out_rg, caps=out_cp,
        tipos=NOME_TIPO, bus=[ix(n) for n in bus], seeds=[ix(n) for n in seeds])
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8")
    print("linhas brutas", len(ledges), "-> trechos", len(out_links), "nos", len(nodes),
          "chaves", len(out_sw), "trafos(nos)", len(out_tf), "reg", len(out_rg), "cap", len(out_cp),
          "KB", OUT.stat().st_size // 1024)

    # alimentacao externa: bolsoes grandes isolados por chave aberta de uma rede viva sao,
    # no estado normal, alimentados por alimentadores fora do conjunto (interligacao).
    g = collections.defaultdict(list)
    for l in out_links:
        g[l["u"]].append(l["v"]); g[l["v"]].append(l["u"])
    for sx in out_sw:
        if sx["fechada"]:
            g[sx["u"]].append(sx["v"]); g[sx["v"]].append(sx["u"])
    def alcance(fontes):
        vivo = set(fontes); q = list(vivo)
        while q:
            n = q.pop()
            for m in g[n]:
                if m not in vivo:
                    vivo.add(m); q.append(m)
        return vivo
    alive = alcance(data["seeds"])
    feeder_of = {}
    for l in out_links:
        if not l.get("h"):
            feeder_of[l["u"]] = l["f"]; feeder_of[l["v"]] = l["f"]
    mortos = set(range(len(nodes))) - alive
    ext = []
    while mortos:
        n0 = mortos.pop(); comp = {n0}; q = [n0]
        while q:
            x = q.pop()
            for m in g[x]:
                if m in mortos:
                    mortos.discard(m); comp.add(m); q.append(m)
        if len(comp) < 30:
            continue
        # no do bolsao ligado, por chave aberta, a rede viva
        for sx in out_sw:
            if not sx["fechada"] and ((sx["u"] in comp and sx["v"] in alive) or (sx["v"] in comp and sx["u"] in alive)):
                no = sx["u"] if sx["u"] in comp else sx["v"]
                fs = collections.Counter(feeder_of[n] for n in comp if n in feeder_of)
                ext.append(dict(n=no, f=fs.most_common(1)[0][0], chave=sx["id"], nos=len(comp)))
                break
    data["ext"] = ext
    data["seeds"] = data["seeds"] + [e["n"] for e in ext]
    OUT.write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8")
    print("bolsoes com alimentacao externa assumida:", [(e["f"], e["nos"]) for e in ext])
    alive = alcance(data["seeds"])
    for fd in data["feeders"]:
        ls = [l for l in out_links if l["f"] == fd["id"] and not l.get("h")]
        got = sum(1 for l in ls if l["u"] in alive)
        print(fd["id"], f"energizado {100*got/len(ls):.1f}% dos trechos")


main()
