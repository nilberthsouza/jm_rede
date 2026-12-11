"""Gera docs/dados/lugares.json: subestacoes (poligonos da BDGD, camada SUB) e locais de
interesse (poligonos do OpenStreetMap, guardados em data/osm/lugares_osm.json; ODbL)."""
import json, pathlib
import pandas as pd
from shapely.geometry import mapping

ROOT = pathlib.Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
# subestacoes pedidas explicitamente mesmo sem alimentador no mapa; Peti e a propria usina (PCH)
ESPECIAIS = {"1574592651": ("SE João Monlevade 4", "subestacao"), "1726869": ("PCH Peti", "usina")}

def arred(c):
    return [arred(x) for x in c] if isinstance(c[0], (list, tuple)) else [round(c[0], 5), round(c[1], 5)]

def nome_se(n):
    n = n.title()
    for a, b in (("Joao", "João"), ("Barao", "Barão"), ("Caete", "Caeté"), (" De ", " de "), (" Do ", " do ")):
        n = n.replace(a, b)
    return "SE " + n

sub = pd.concat([pd.read_pickle(RAW / "SUB_lugares.pkl"), pd.read_pickle(RAW / "SUB_todas.pkl")]).drop_duplicates("COD_ID")
usadas = set(pd.read_pickle(RAW / "CTMT.pkl")["SUB"].astype(str))
feats = []
for r in sub.itertuples():
    cod = str(r.COD_ID)
    if cod in ESPECIAIS: nome, cat = ESPECIAIS[cod]
    elif cod in usadas: nome, cat = nome_se(r.NOME), "subestacao"
    else: continue
    g = mapping(r.geometry.simplify(0.00001))
    feats.append(dict(type="Feature", properties=dict(nome=nome, cat=cat, fonte="BDGD SUB " + cod),
                      geometry=dict(type=g["type"], coordinates=arred(list(g["coordinates"])))))
for o in json.load(open(ROOT / "data" / "osm" / "lugares_osm.json", encoding="utf-8")):
    g = o["geometry"]
    feats.append(dict(type="Feature", properties=dict(nome=o["nome"], cat=o["cat"], fonte="OpenStreetMap " + o["osm"]),
                      geometry=dict(type=g["type"], coordinates=arred(g["coordinates"]))))
out = ROOT / "docs" / "dados" / "lugares.json"
out.write_text(json.dumps(dict(type="FeatureCollection", features=feats), ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print(len(feats), "locais", out.stat().st_size // 1024, "KB")
