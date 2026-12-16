#!/usr/bin/env python3
"""
«رضا العملاء وجودة التواصل»: قراءة قسمي المعاملين من ملف «المنصة الشاملة» لكل فرع.

الملفات للقراءة فقط، ولا يُكتب فيها شيء. لا معرّفات ملفات في المستودع:
المعرّفات في مستندات `branches` بقاعدة البيانات، والقراءات الخام خارج المستودع.

الخطوات (مع «حدث المؤشرات»، ومهمة «تحديث مؤشرات الفروع» اليومية):
  1. لكل فرع في `branches`: اقرأ ورقة «تجربة العملاء B1» كاملة بموصل Google Sheets
     (`get_values` على النطاق  'تجربة العملاء B1'!A1:U3000). الناتج كبير فيُحفظ في ملف؛
     انسخه إلى  <dir>/<slug>.json  كما هو (JSON فيه "values").
  2. python3 tools/indicators.py <dir> --out <out> --date YYYY-MM-DD
     يكتب في <out>:
       docs.json      كل المستندات (indicators و indicatorDetails) مع بصمة كل مستند
       hashes.tsv     collection<TAB>id<TAB>hash<TAB>md5   البصمة للمقارنة بما في القاعدة،
                      و md5 يساوي  md5(data::text)  في القاعدة بعد الكتابة
       sql/<collection>__<id>.sql   جملة upsert لكل مستند
       summary.txt    ملخص لكل فرع للمراجعة
  3. قارن البصمات بما في القاعدة (`data->>'hash'`) ونفّذ ملفات SQL للمستندات التي تغيّرت فقط،
     ثم تحقق أن  md5(data::text)  لكل مستند كُتب يساوي العمود الرابع في hashes.tsv.
     للمقارنة آليًا: احفظ ناتج
       select collection, id, data->>'hash' as hash from public.docs where collection in ('indicators','indicatorDetails')
     في ملف ومرّره بـ  --have <file>  فيُكتب changed.tsv
     (collection<TAB>id<TAB>ملف SQL<TAB>md5<TAB>جديد/تغيّر) بما تغيّر فقط.

موضع كل قسم يُحدَّد بالرمز والاسم لا برقم الصف (تعليمات مدير المنصة):
  B.Br 1.1  معامل رضا العملاء        A.Br 1.2  معامل جودة التواصل
والأعمدة من عناوين الصف نفسه. لا يُحسب أي رقم غير العدّ (برامج مخططة/معتمدة/منفذة).

الشكل المحفوظ:
  indicators/<slug>__<indicator>   الصف الرئيسي للمعامل (كما كان، تقرؤه شاشة العرض)
  indicatorDetails/<slug>__<indicator>   v: 2 — مكونات الفرع، أبرز الملاحظات، وكل مرحلة مسمّاة
"""
import argparse
import hashlib
import json
import os
import re
import sys

SHEET = "تجربة العملاء B1"
INDICATORS = [
    ("satisfaction", "B.Br 1.1", "معامل رضا العملاء"),
    ("communication", "A.Br 1.2", "معامل جودة التواصل"),
]
OWNER = "مسؤول المؤشر"
APPROVAL = "إعتماد التخطيط وفق المحددات"
DONE = "حالة إتمام البرنامج"
# ترتيب القيم السبع في كل صف
FIELDS = ["prior", "annualTarget", "s1Target", "s1Result", "s2Target", "s2Result", "yearEnd"]
EMPTY = {"", "-", "-%", "—", "–"}


def clean(v):
    """نص الخلية كما هو، بلا فراغات الأطراف وبلا أسطر متعددة."""
    if v is None:
        return ""
    return re.sub(r"\s+", " ", str(v).replace("‏", "").replace("‎", "")).strip()


def val(v):
    """قيمة خلية: None إذا كانت فارغة أو شرطة."""
    s = clean(v)
    return None if s in EMPTY else s


def text(v):
    """نص متعدد الأسطر (أبرز الملاحظات): تبقى الأسطر كما كُتبت."""
    if v is None:
        return ""
    lines = [re.sub(r"[ \t ]+", " ", x).strip() for x in str(v).replace("\r", "").split("\n")]
    return "\n".join(x for x in lines if x)


def header_field(label):
    s = clean(label)
    if s == OWNER:
        return "owner"
    if s == "حالة المؤشر":
        return "status"
    if s.startswith("نتيجة عام"):
        return "prior"
    if s.startswith("المستهدف / الطالب") or s.startswith("المستهدف/الطالب"):
        return "perStudent"
    if s.startswith("مستهدف عام"):
        return "annualTarget"
    if s == "مستهدف الفصل الأول":
        return "s1Target"
    if s == "نتيجة الفصل الأول":
        return "s1Result"
    if s == "مستهدف الفصل الثاني":
        return "s2Target"
    if s == "نتيجة الفصل الثاني":
        return "s2Result"
    if s == "أداء نهاية العام":
        return "yearEnd"
    return None


class Sheet:
    def __init__(self, values):
        self.rows = [list(r) + [""] * (21 - len(r)) for r in values]

    def __len__(self):
        return len(self.rows)

    def row(self, i):  # رقم الصف كما في الملف (يبدأ من 1)
        return self.rows[i - 1] if 1 <= i <= len(self.rows) else [""] * 21

    def cell(self, i, c):
        r = self.row(i)
        return r[c] if c < len(r) else ""

    def blank(self, i):
        return not any(clean(x) for x in self.row(i))


def find_anchor(sh, code, title):
    hits = [i for i in range(1, len(sh) + 1) if clean(sh.cell(i, 1)) == code and title in clean(sh.cell(i, 2))]
    if len(hits) != 1:
        raise ValueError(f"القسم {code} {title}: وُجد {len(hits)} مرة")
    return hits[0]


def header_map(sh, i, first_col):
    """عمود ← حقل، من عناوين صف العناوين."""
    m = {}
    for c in range(first_col, 21):
        f = header_field(sh.cell(i, c))
        if f and f not in m.values():
            m[c] = f
    return m


def values_by_header(sh, i, hmap, skip=()):
    out = {}
    for c, f in hmap.items():
        if f in skip:
            continue
        out[f] = val(sh.cell(i, c))
    return out


def seven(d):
    return [d.get(f) for f in FIELDS]


def trim(lst):
    lst = list(lst)
    while lst and lst[-1] is None:
        lst.pop()
    return lst


def term_key(s):
    s = clean(s)
    m = re.match(r"^(?:ال)?فصل\s*(?:ال)?(1|2|أول|ثاني|الأول|الثاني)$", s)
    if not m:
        return "0"
    return "1" if m.group(1) in ("1", "أول", "الأول") else "2"


def parse_plan(sh, h, end):
    """جدول «خطة العمل» من صف عناوينه: يُعدّ ما له اسم برنامج فقط."""
    labels = [clean(x) for x in sh.row(h)]
    a = labels.index(APPROVAL)
    d = labels.index(DONE) if DONE in labels else None
    name = next((c for c, s in enumerate(labels) if s.startswith("اسم")), None)
    term = next((c for c, s in enumerate(labels) if s == "وقت التنفيذ"), None)
    kind = "part" if any(s.startswith("آلية المشاركة") for s in labels) else "prog"
    counts = {}  # term -> [planned, approved, done]
    no_box = 0
    odd = 0
    blanks = 0
    i = h + 1
    while i <= end:
        r = sh.row(i)
        if APPROVAL in [clean(x) for x in r] or clean(r[5]) == OWNER or clean(r[1]) == "خطة العمل":
            break
        if sh.blank(i):
            blanks += 1
            if blanks >= 2:
                break
            i += 1
            continue
        blanks = 0
        nm = clean(r[name]) if name is not None else ""
        box_a, box_d = clean(r[a]), clean(r[d]) if d is not None else ""
        boxed = box_a in ("TRUE", "FALSE") or box_d in ("TRUE", "FALSE")
        termed = term is not None and term_key(r[term]) != "0"
        if not boxed and not (nm and termed):
            b = clean(r[1])
            if (b and not re.match(r"[\w\u0600-\u06FF]", b)) or any(clean(x).startswith(("الرجوع إلى", "بداية الصفحة")) for x in r):
                break  # عنوان القسم التالي أو رابط الرجوع
            if nm:
                odd += 1  # برنامج مكتوب في غير جدوله (أعمدته لا تطابق العناوين): لا يُعدّ ويُذكر
            i += 1
            continue
        if nm:
            t = term_key(r[term]) if term is not None else "0"
            c = counts.setdefault(t, [0, 0, 0])
            c[0] += 1
            if box_a == "TRUE":
                c[1] += 1
            if box_d == "TRUE":
                c[2] += 1
            if box_a not in ("TRUE", "FALSE"):
                no_box += 1
        i += 1
    return kind, counts, no_box, odd


def parse_section(sh, start, end, ind):
    # ---- صف المعامل على مستوى الفرع
    hrow = next((i for i in range(start + 1, min(start + 12, end) + 1) if clean(sh.cell(i, 1)) == OWNER), None)
    if hrow is None:
        raise ValueError(f"لا صف عناوين بعد الرمز عند الصف {start}")
    hmap = header_map(sh, hrow, 1)
    main = values_by_header(sh, hrow + 1, hmap)
    names = [clean(x) for x in sh.row(start + 1)[2:] if clean(x)]

    stage_heads = [i for i in range(hrow + 1, end + 1) if clean(sh.cell(i, 5)) == OWNER]
    first_stage = stage_heads[0] if stage_heads else end + 1

    # مكونات الفرع: الصفوف بعد صف القيم حتى أول صف فارغ
    comp = []
    i = hrow + 2
    while i < first_stage and clean(sh.cell(i, 2)) and "أبرز" not in clean(sh.cell(i, 1)):
        v = values_by_header(sh, i, hmap, skip=("owner", "status"))
        comp.append([clean(sh.cell(i, 2))] + trim(seven(v)))
        i += 1

    # أبرز الملاحظات: عنوان فيه «أبرز» وتحته نص في العمود نفسه
    highlights = []
    for r in range(i, first_stage):
        for c in range(1, 21):
            t = clean(sh.cell(r, c))
            if "أبرز" in t and len(t) < 90:
                body = []
                for rr in range(r + 1, first_stage):
                    row_titles = any("أبرز" in clean(x) and len(clean(x)) < 90 for x in sh.row(rr))
                    if row_titles:
                        break
                    b = text(sh.cell(rr, c))
                    if b:
                        body.append(b)
                highlights.append([re.sub(r"^[^\w؀-ۿ]+", "", t).strip(), "\n".join(body)])

    # ---- المراحل
    stages = []
    unnamed = 0
    for k, h in enumerate(stage_heads):
        nm = clean(sh.cell(h, 1))
        if not nm:
            unnamed += 1
            continue
        stop = (stage_heads[k + 1] - 1) if k + 1 < len(stage_heads) else end
        sm = header_map(sh, h, 5)
        v = values_by_header(sh, h + 1, sm)
        st = {"n": nm}
        if v.get("owner"):
            st["o"] = v["owner"]
        vals = trim(seven(v))
        if vals:
            st["v"] = vals
        subs = []
        r = h + 2
        while r <= stop and clean(sh.cell(r, 6)) and clean(sh.cell(r, 5)) != OWNER:
            sv = values_by_header(sh, r, sm, skip=("owner", "prior"))
            row = [clean(sh.cell(r, 6)), sv.get("perStudent")] + [sv.get(f) for f in FIELDS[1:]]
            subs.append(trim(row))
            r += 1
        if any(len(x) > 1 for x in subs):
            st["cn"] = [x[0] for x in subs]
            st["c"] = [x[1:] for x in subs]
        for r in range(h + 1, stop + 1):
            row = sh.row(r)
            if clean(row[1]).startswith("عدد طلاب المرحلة"):
                st["sc"] = val(row[2])
            lab = [(c, clean(x)) for c, x in enumerate(row) if clean(x).startswith("عدد المشاركات")]
            if lab:
                part = [None, None, None]  # المستهدفة، المخطط لها، المنفذة
                for j, (c, name) in enumerate(lab):
                    nxt = lab[j + 1][0] if j + 1 < len(lab) else 21
                    k = 0 if "المستهدفة" in name else 1 if "المخطط" in name else 2 if "المنفذة" in name else None
                    if k is not None:
                        part[k] = next((val(row[x]) for x in range(c + 1, nxt) if val(row[x]) is not None), None)
                if trim(part):
                    st["p"] = trim(part)
            if APPROVAL in [clean(x) for x in row]:
                kind, counts, no_box, odd = parse_plan(sh, r, stop)
                if odd:
                    st["x"] = st.get("x", 0) + odd
                if counts:
                    pl = st.setdefault("w", {})
                    cur = pl.setdefault(kind, {})
                    for t, c3 in counts.items():
                        old = cur.get(t, [0, 0, 0])
                        cur[t] = [old[0] + c3[0], old[1] + c3[1], old[2] + c3[2]]
                if no_box:
                    st["nb"] = st.get("nb", 0) + no_box
        stages.append(st)
    return {
        "codeRow": start,
        "headerRow": hrow,
        "main": main,
        "names": names,
        "comp": [c for c in comp],
        "highlights": [h for h in highlights if h[0]],
        "stages": stages,
        "unnamed": unnamed,
    }


def cell_value(raw):
    """القاعدة نفسها في الواجهة: الرقم يُملأ فقط حين يكون النص رقمًا صريحًا."""
    if raw is None:
        return None
    s = raw.strip()
    m = re.fullmatch(r"(-?\d+(?:\.\d+)?)\s*%", s)
    if m:
        return {"raw": s, "num": float(m.group(1)), "unit": "%"}
    m = re.fullmatch(r"-?\d+(?:\.\d+)?", s.replace(",", ""))
    if m:
        return {"raw": s, "num": float(s.replace(",", "")), "unit": ""}
    return {"raw": s, "num": None, "unit": ""}


def num_clean(d):
    """الأعداد الصحيحة بلا كسر عشري حتى يطابق JSON ما في القاعدة."""
    if isinstance(d, dict):
        return {k: num_clean(v) for k, v in d.items()}
    if isinstance(d, list):
        return [num_clean(v) for v in d]
    if isinstance(d, float) and d.is_integer():
        return int(d)
    return d


def digest(doc):
    body = {k: v for k, v in doc.items() if k not in ("hash", "capturedAt")}
    s = json.dumps(body, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(s.encode("utf-8")).hexdigest()[:16]


def pg_text(v):
    """النص الذي يطبعه Postgres لقيمة jsonb (`data::text`)، ليُقارن md5 بعد الكتابة."""
    if isinstance(v, dict):
        keys = sorted(v, key=lambda k: (len(k.encode("utf-8")), k.encode("utf-8")))
        return "{" + ", ".join(json.dumps(k, ensure_ascii=False) + ": " + pg_text(v[k]) for k in keys) + "}"
    if isinstance(v, list):
        return "[" + ", ".join(pg_text(x) for x in v) + "]"
    return json.dumps(v, ensure_ascii=False)


def pg_md5(doc):
    return hashlib.md5(pg_text(doc).encode("utf-8")).hexdigest()


def build_docs(slug, values, date):
    sh = Sheet(values)
    anchors = {key: find_anchor(sh, code, title) for key, code, title in INDICATORS}
    order = sorted(anchors.items(), key=lambda kv: kv[1])
    docs = []
    summary = []
    for n, (key, start) in enumerate(order):
        end = (order[n + 1][1] - 1) if n + 1 < len(order) else len(sh)
        code, title = next((c, t) for k, c, t in INDICATORS if k == key)
        sec = parse_section(sh, start, end, key)
        m = sec["main"]
        ind = {
            "id": f"{slug}__{key}",
            "branch": slug,
            "indicator": key,
            "code": code,
            "title": title,
            "owner": m.get("owner"),
            "status": m.get("status"),
            **{f: cell_value(m.get(f)) for f in FIELDS},
            "components": sec["names"],
            "note": None,
            "source": "sheet-" + slug,
            "capturedAt": date,
            "sourceRow": sec["headerRow"] + 1,
        }
        # أسماء مكونات المراحل تُكتب مرة واحدة إن كانت واحدة في كل المراحل
        lists = [s["cn"] for s in sec["stages"] if "cn" in s]
        cn = lists[0] if lists else []
        for s in sec["stages"]:
            if s.get("cn") == cn:
                del s["cn"]
        det = {
            "id": f"{slug}__{key}",
            "v": 2,
            "branch": slug,
            "indicator": key,
            "comp": sec["comp"],
            "cn": cn,
            "highlights": sec["highlights"],
            "stages": sec["stages"],
            "unnamed": sec["unnamed"],
            "source": "sheet-" + slug,
            "capturedAt": date,
        }
        if not any(len(c) > 1 for c in det["comp"]):
            det["comp"] = [[c[0]] for c in det["comp"]]
        for coll, d in (("indicators", ind), ("indicatorDetails", det)):
            d = num_clean(d)
            d["hash"] = digest(d)
            docs.append((coll, d))
        st = sec["stages"]
        plans = [0, 0, 0]
        for s in st:
            for kind in s.get("w", {}).values():
                for c3 in kind.values():
                    plans = [plans[0] + c3[0], plans[1] + c3[1], plans[2] + c3[2]]
        summary.append(
            f"{slug:14} {key:13} الصف {start:4} | المسؤول: {m.get('owner')} | الحالة: {m.get('status')} | "
            f"سابق {m.get('prior')} مستهدف {m.get('annualTarget')} م.ف1 {m.get('s1Target')} ن.ف1 {m.get('s1Result')} "
            f"م.ف2 {m.get('s2Target')} ن.ف2 {m.get('s2Result')} نهاية {m.get('yearEnd')} | "
            f"مراحل {len(st)} (بلا اسم {sec['unnamed']}) بمسؤول {sum(1 for s in st if s.get('o'))} "
            f"بنتيجة ف1 {sum(1 for s in st if len(s.get('v', [])) > 3 and s['v'][3])} | "
            f"برامج مخططة {plans[0]} معتمدة {plans[1]} منفذة {plans[2]} | ملاحظات {len(sec['highlights'])}"
        )
    return docs, summary


def sql_for(coll, doc):
    payload = json.dumps(doc, ensure_ascii=False, separators=(",", ":"))
    tag = "$d$"
    assert tag not in payload
    return (
        f"insert into public.docs (collection, id, data) values ('{coll}', '{doc['id']}', {tag}{payload}{tag}::jsonb) "
        "on conflict (collection, id) do update set data = excluded.data;"
    )


def load_values(path):
    """قيم الورقة من ملف ناتج get_values، أيًّا كان غلافه (JSON فيه values، أو نص JSON داخل حقل)."""

    def dig(x, depth=0):
        if depth > 6:
            return None
        if isinstance(x, dict):
            if isinstance(x.get("values"), list):
                return x["values"]
            for k in ("result", "content", "text", "data", "structuredContent"):
                if k in x:
                    v = dig(x[k], depth + 1)
                    if v is not None:
                        return v
            return None
        if isinstance(x, list):
            if x and all(isinstance(r, list) for r in x):
                return x
            for item in x:
                v = dig(item, depth + 1)
                if v is not None:
                    return v
            return None
        if isinstance(x, str):
            i = x.find("{")
            if i < 0:
                return None
            try:
                return dig(json.JSONDecoder().raw_decode(x[i:])[0], depth + 1)
            except ValueError:
                return None
        return None

    text = open(path, encoding="utf-8").read()
    try:
        values = dig(json.loads(text))
    except ValueError:
        values = dig(text)
    if values is None:
        raise ValueError("لا قيم في الملف (المتوقع JSON فيه values)")
    return values


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("dir", help="مجلد فيه <slug>.json لكل فرع (ناتج get_values)")
    ap.add_argument("--out", required=True)
    ap.add_argument("--date", required=True, help="تاريخ القراءة YYYY-MM-DD")
    ap.add_argument("--have", help="ملف JSON فيه ما في القاعدة الآن: [{collection, id, hash}]؛ يُكتب changed.tsv بما تغيّر فقط")
    a = ap.parse_args()
    os.makedirs(os.path.join(a.out, "sql"), exist_ok=True)
    all_docs, lines, hashes, failed = [], [], [], []
    for f in sorted(os.listdir(a.dir)):
        if not f.endswith(".json"):
            continue
        slug = f[:-5]
        try:
            docs, summary = build_docs(slug, load_values(os.path.join(a.dir, f)), a.date)
        except Exception as e:  # ملف لم يُقرأ: يُذكر ولا يوقف البقية
            failed.append(f"{slug}: {e}")
            continue
        lines += summary
        for coll, d in docs:
            all_docs.append({"collection": coll, "doc": d})
            hashes.append(f"{coll}\t{d['id']}\t{d['hash']}\t{pg_md5(d)}")
            with open(os.path.join(a.out, "sql", f"{coll}__{d['id']}.sql"), "w", encoding="utf-8") as w:
                w.write(sql_for(coll, d))
    json.dump(all_docs, open(os.path.join(a.out, "docs.json"), "w", encoding="utf-8"), ensure_ascii=False)
    open(os.path.join(a.out, "hashes.tsv"), "w", encoding="utf-8").write("\n".join(hashes) + "\n")
    open(os.path.join(a.out, "summary.txt"), "w", encoding="utf-8").write("\n".join(lines + ["فشل: " + x for x in failed]) + "\n")
    print("\n".join(lines))
    if a.have:
        have = {(h["collection"], h["id"]): h.get("hash") for h in load_have(a.have)}
        changed = []
        for line in hashes:
            coll, did, h, md5 = line.split("\t")
            if have.get((coll, did)) != h:
                changed.append(f"{coll}\t{did}\tsql/{coll}__{did}.sql\t{md5}\t{'جديد' if (coll, did) not in have else 'تغيّر'}")
        open(os.path.join(a.out, "changed.tsv"), "w", encoding="utf-8").write("\n".join(changed) + ("\n" if changed else ""))
        print(f"\nتغيّر {len(changed)} من {len(hashes)} مستندًا (changed.tsv)")
    for x in failed:
        print("فشل:", x, file=sys.stderr)
    sys.exit(1 if failed else 0)


def load_have(path):
    """[{collection, id, hash}] من ملف JSON، ولو كان داخل غلاف ناتج الأداة."""
    text = open(path, encoding="utf-8").read()
    m = re.search(r"\[\s*\{.*\}\s*\]", text, re.S)
    rows = json.loads(m.group(0) if m else text)
    return [r for r in rows if isinstance(r, dict) and "collection" in r and "id" in r]


if __name__ == "__main__":
    main()
