# Plan d'affaires — Régie vidéo mobile 4K

| Dossier | Contenu | État |
|:---|:---|:---|
| `v1_60_journees/` | Plan complet (Word et Markdown), crédit de 5 ans, 60 journées en An 1 | Terminé, remplacé par la v2 |
| `v2_bts_20_factures/` | Modèle financier : crédit BTS de 10 ans, 20 factures en An 1 | Calcul fait, document à rédiger |

Régénérer la v1 (Python, `python-docx` et `pandoc` requis) :

    cd v1_60_journees && python3 doc.py && python3 mk.py

Afficher les résultats de la v2 : `python3 v2_bts_20_factures/engine.py`
