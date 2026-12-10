"""Extrai da BDGD (CEMIG-D) so o necessario para os alimentadores de Joao Monlevade.

Le cada camada filtrada por CTMT e salva em data/raw/*.pkl (nao versionado).
Uso: python extrair_bdgd.py CAMINHO_DO_GDB
"""
import pathlib, sys, time
import pyogrio, pandas as pd

FEEDERS = ["JMLT306","JMLT307","JMLT308","JMLT309","JMLT310","JMLT311","JMLT314","JMLT315","JMLT316","NERU12"]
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
