"""Pick the 1,026 real pairs shown in the story, one for every ten pairs of identical captions.

    python tools/make_pairs.py <folder with the contest CSVs> <COMAS_P3_STEP1_RQ1_INTERIM_PAIRS_V1.csv>

Writes tools/pairs.json, the rows of PAIRS in data.js (there, quotes around a whole caption are removed).
"""

import json
from pathlib import Path
import re
import sys

import pandas as pd

# Captions we do not want to show. The pair next to them is used instead.
SKIP = re.compile(r"\b(fuck\w*|shit\w*|cunt|dick|cock|penis|pussy|tits?|boobs?|ass|asshole|bitch\w*|sex\w*|rape\w*|nigg\w*|fag\w*|retard\w*|jew\w*|gay|lesbian|trans\w*|trump\w*|biden|hitler|nazi\w*|muslim\w*|black|whore|slut|suicide|kill\w*|porn|blow ?job|balls|horny|erect\w*|viagra|masturbat\w*|isis|epstein|weinstein|mexican\w*|chinese|immigrant\w*|condom\w*|orgasm|virgin|white|whites|racist|obama|hillary|pence|kavanaugh|cosby|me too|metoo|covid|corona\w*)\b", re.I)


def contest_pairs(path, contest):
    """Captions that appear exactly twice in a contest, with the copy with more votes first."""
    d = pd.read_csv(path, keep_default_na=False)
    d = d[(d.caption.str.strip() != "") & (d.votes.astype(float) > 0)]
    d["score"] = (d.not_funny + 2 * d.somewhat_funny + 3 * d.funny) / d.votes
    twice = d[d.groupby("caption").caption.transform("size") == 2]
    twice = twice.sort_values(["caption", "votes"], ascending=[True, False], kind="stable")
    a, b = twice.iloc[::2], twice.iloc[1::2]
    return pd.DataFrame({"c": contest, "t": a.caption.values, "na": a.votes.values, "nb": b.votes.values,
                         "ma": a.score.values, "mb": b.score.values})


def main():
    folder, eligible = Path(sys.argv[1]), pd.read_csv(sys.argv[2])
    p = pd.concat([contest_pairs(folder / f"{c}.csv", int(c)) for c in sorted(eligible.contest_id.unique())])
    p["gap"] = (p.ma - p.mb).abs()
    assert len(p) == len(eligible) == 10260
    untied = p[(p.na != p.nb) & (p.gap > 1e-9)]
    print(f"{len(p)} pairs, typical gap {p.gap.median():.4f}, {(untied.ma > untied.mb).sum()} of {len(untied)} with more votes and a higher score")

    p = p.sort_values(["gap", "c", "t"], kind="stable").reset_index(drop=True)
    rows = []
    for i in range(5, len(p), 10):
        for k in (0, 1, -1, 2, -2, 3, -3, 4, -4, -5):
            if i + k < len(p) and 8 <= len(p.t[i + k]) <= 95 and not SKIP.search(p.t[i + k]):
                break
        r = p.loc[i + k]
        rows.append([int(r.c), r.t.strip(), int(r.na), int(r.nb), round(float(r.ma), 3), round(float(r.mb), 3)])
    Path(__file__).with_name("pairs.json").write_text(json.dumps(rows, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


if __name__ == "__main__":
    main()
