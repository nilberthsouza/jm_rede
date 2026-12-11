"""Lista as chaves normalmente abertas (NA) e quais alimentadores cada uma interliga.
Mesma logica de energizacao do site. Saida: docs/dados/chaves_na.csv"""
import collections, csv, json, pathlib
D = pathlib.Path(__file__).resolve().parent.parent / "docs" / "dados"
d = json.load(open(D / "rede.json", encoding="utf-8"))
N = len(d["nodes"]); FE = d["feeders"]; bus = set(d["bus"])
adj = collections.defaultdict(list)
for l in d["links"]:
    adj[l["u"]].append(l["v"]); adj[l["v"]].append(l["u"])
for s in d["switches"]:
    if s["fechada"]:
        adj[s["u"]].append(s["v"]); adj[s["v"]].append(s["u"])
def bfs(src, skip_bus, alive=None):
    own = {}; q = []
    for n, i in src:
        if n not in own: own[n] = i; q.append(n)
    for n in q:
        for m in adj[n]:
            if m in own or (skip_bus and m in bus) or (alive is not None and m not in alive): continue
            own[m] = own[n]; q.append(m)
    return own
alive = bfs([(n, 0) for n in d["seeds"]], False)
idx = {f["id"]: i for i, f in enumerate(FE)}
own = bfs([(f["src"], i) for i, f in enumerate(FE) if f["src"] in alive] + [(e["n"], idx[e["f"]]) for e in d.get("ext", [])], True, alive)
rows = []
for s in d["switches"]:
    if s["fechada"]: continue
    a, b = own.get(s["u"]), own.get(s["v"])
    fa = FE[a]["id"] if a is not None else ""
    fb = FE[b]["id"] if b is not None else ""
    interliga = "sim" if fa and fb and fa != fb else "nao"
    rows.append([s["id"], d["tipos"][s["tipo"]], s["tip"], s["fases"], s["inom"], s["tele"], s["f"], fa, fb, interliga, s["p"][1], s["p"][0]])
with open(D / "chaves_na.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f); w.writerow(["id", "tipo", "tip_unid", "fases", "corrente_A", "telecomandada", "alimentador_cadastro", "lado_1", "lado_2", "interliga", "lat", "lon"])
    w.writerows(rows)
c = collections.Counter((r[7], r[8]) for r in rows if r[9] == "sim")
print(len(rows), "chaves NA;", sum(1 for r in rows if r[9] == "sim"), "interligam alimentadores diferentes")
for (a, b), n in sorted(c.items()): print(f"  {a} - {b}: {n}")
