"""Gera docs/dados/lugares.json: subestacoes (poligonos da BDGD, camada SUB) e locais de
interesse (poligonos do OpenStreetMap, guardados em data/osm/lugares_osm.json; ODbL)."""
import json, pathlib
import pandas as pd
from shapely.geometry import mapping

ROOT = pathlib.Path(__file__).resolve().parent.parent
SUBS = {"1726793": "Joao Monlevade 3", "1574592651": "Joao Monlevade 4", "1726809": "Nova Era 1"}
ACENTO = {"Joao Monlevade 3": "João Monlevade 3", "Joao Monlevade 4": "João Monlevade 4"}

def arred(c):
    return [arred(x) for x in c] if isinstance(c[0], (list, tuple)) else [round(c[0], 5), round(c[1], 5)]

feats = []
sub = pd.read_pickle(ROOT / "data" / "raw" / "SUB_todas.pkl")
for r in sub.itertuples():
    if str(r.COD_ID) in SUBS:
        nome = SUBS[str(r.COD_ID)]
        g = mapping(r.geometry.simplify(0.00001))
        feats.append(dict(type="Feature", properties=dict(nome="SE " + ACENTO.get(nome, nome), cat="subestacao", fonte="BDGD SUB " + str(r.COD_ID)),
                          geometry=dict(type=g["type"], coordinates=arred(list(g["coordinates"])))))
for o in json.load(open(ROOT / "data" / "osm" / "lugares_osm.json", encoding="utf-8")):
    g = o["geometry"]
    feats.append(dict(type="Feature", properties=dict(nome=o["nome"], cat=o["cat"], fonte="OpenStreetMap " + o["osm"]),
                      geometry=dict(type=g["type"], coordinates=arred(g["coordinates"]))))
out = ROOT / "docs" / "dados" / "lugares.json"
out.write_text(json.dumps(dict(type="FeatureCollection", features=feats), ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print(len(feats), "locais", out.stat().st_size // 1024, "KB")
