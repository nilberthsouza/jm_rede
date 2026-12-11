"""Extrai da BDGD (CEMIG-D) so o necessario para os alimentadores listados em alimentadores.json
(Joao Monlevade, Santa Barbara e Barao de Cocais).

Le cada camada filtrada por CTMT e salva em data/raw/*.pkl (nao versionado).
Uso: python extrair_bdgd.py CAMINHO_DO_GDB
"""
import pathlib, sys, time
import pyogrio, pandas as pd

import json
FEEDERS = json.load(open(pathlib.Path(__file__).resolve().parent / "alimentadores.json"))["alimentadores"]
OUT = pathlib.Path(__file__).resolve().parent.parent / "data" / "raw"
OUT.mkdir(parents=True, exist_ok=True)
gdb = sys.argv[1]
inlist = "(" + ",".join(f"'{f}'" for f in FEEDERS) + ")"
for layer in ["CTMT", "SSDMT", "UNSEMT", "UNTRMT", "UNREMT", "UNCRMT"]:
    t = time.time()
    where = f"COD_ID IN {inlist}" if layer == "CTMT" else f"CTMT IN {inlist}"
    df = pyogrio.read_dataframe(gdb, layer=layer, where=where)
    df.to_pickle(OUT / f"{layer}.pkl")
    print(layer, len(df), f"{time.time()-t:.0f}s", flush=True)
    if layer == "CTMT":
        sl = "(" + ",".join(f"'{x}'" for x in df["SUB"].unique()) + ")"
        sub = pyogrio.read_dataframe(gdb, layer="SUB", where=f"COD_ID IN {sl}")
        sub.to_pickle(OUT / "SUB_todas.pkl")
        print("SUB", len(sub), flush=True)
