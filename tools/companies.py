#!/usr/bin/env python3
"""
«الشركات المنافسة»: قراءة ملف «شركات تعليمية منافسة» (ورقة لكل شهر مقارنة).

الملف للقراءة فقط ولا يُكتب فيه شيء. لا معرّف ملف في المستودع: الرابط في حقل sourceUrl
بمستندات المجموعة rivalCompanies (لمدير المنصة وحده: owner_collection في supabase/schema.sql).

الخطوات (المهمة الأسبوعية «تحديث الشركات المنافسة»، ومع «حدث المؤشرات»):
  1. اقرأ أسماء كل أوراق الملف (get_spreadsheet بالحقل sheets.properties)، ثم لكل ورقة
     get_values على النطاق  '<اسم الورقة>'!A1:AZ200  واحفظ الناتج كما هو في  <dir>/<رقم الورقة>.json
     واكتب  <dir>/sheets.json  = {"<رقم الورقة>": "<اسم الورقة>"}.
  2. python3 tools/companies.py <dir> --out <out> --url <رابط الملف> [--have have.json]
     يكتب docs.json و sql/<id>.sql و changed.tsv (id، ملف SQL، md5، جديد/تغيّر).
     have.json ناتج:  select id, data->>'hash' as hash from public.docs where collection='rivalCompanies'
  3. نفّذ ملفات SQL لما في changed.tsv، وتحقق أن md5(data::text) يساوي العمود الثالث.

الأعمدة من العناوين لا من مواضعها، فالعمود الجديد في الملف يظهر في الصفحة بعنوانه (المقارنة وجهًا لوجه).
القيم كما كُتبت بلا أي حساب. تاريخ التأسيس وحده تُحفظ منه السنة فقط (طلب مدير المنصة).

الشكل: rivalCompanies/<YYYY-MM>  { v, month, sheet, title, cols: [[key, label, group]],
        rows: [{ n: اسم الشركة, c: { key: نص الخلية } }], sourceUrl, readAt, hash }
"""
import argparse
import hashlib
import json
import os
import re
import sys
from datetime import datetime, timezone

MONTHS = ["يناير", "فبراير", "مارس", "ابريل", "مايو", "يونيو", "يوليو", "اغسطس", "سبتمبر", "اكتوبر", "نوفمبر", "ديسمبر"]
# مفتاح كل عمود معروف من عنوانه بعد التوحيد (norm)؛ غير المعروف يأخذ مفتاحًا من عنوانه
KEYS = {
    "التاسيس": "founded", "تاريخ التاسيس": "founded", "عدد السنوات": "years", "عدد الفروع": "branches", "المدن": "cities",
    "عدد المدن": "cities", "مدرجه في سوق الاسهم": "listed", "عدد الطلاب": "students",
    "متوسط عدد الطلاب في الفرع الواحد": "perBranch", "ميزانيه التسويق": "budget", "النمو": "growth",
    "فروع جديده لهذا العام": "newBranches", "تعامل مع شركات تسويق": "agencies", "مدير الاداره هل لديه سكرتير": "secretary",
    "تبعيه الاداره": "reportsTo", "عدد موظفي الاداره": "staff", "تفرغ مسؤولي التواصل": "commsFree",
    "تفرغ مسؤولي التسجيل": "regFree", "المؤشرات": "kpis", "الانسحاب": "withdrawal", "الموقع الالكتروني": "website",
    "برنامج للشكاوي": "complaints",
}
NAME = "اسم الشركه"
NONE = {"", "-", "–", "—"}


def clean(v):
    return re.sub(r"\s+", " ", re.sub("[\u200b-\u200f\u202a-\u202e\u2066-\u2069]", "", "" if v is None else str(v))).strip()


def norm(v):
    s = re.sub("[\u064b-\u0652\u0640]", "", clean(v))
    return re.sub("[أإآ]", "ا", s).replace("ة", "ه").replace("ى", "ي")


def digits(s):
    return s.translate(str.maketrans("٠١٢٣٤٥٦٧٨٩", "0123456789"))


def month_of(*texts):
    for t in texts:
        s = digits(norm(t))
        y = re.search(r"\b(20\d\d)\b", s)
        for i, m in enumerate(MONTHS):
            if y and m in s:
                return "%s-%02d" % (y.group(1), i + 1)
    return None


def load_values(path):
    """قيم الورقة من ملف ناتج get_values، أيًّا كان غلافه."""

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
        if isinstance(x, str) and "{" in x:
            try:
                return dig(json.JSONDecoder().raw_decode(x[x.find("{"):])[0], depth + 1)
            except ValueError:
                return None
        return None

    with open(path, encoding="utf-8") as f:
        v = dig(json.load(f))
    if not v:
        raise ValueError("لا قيم في الملف")
    return v


def parse(values, sheet, url, read_at):
    at = lambda r, c: clean(values[r][c]) if r < len(values) and c < len(values[r]) else ""
    head = next((r for r in range(min(len(values), 12)) if NAME in [norm(x) for x in values[r]]), None)
    if head is None:
        raise ValueError("لا عمود «اسم الشركة»")
    name_col = [norm(x) for x in values[head]].index(NAME)
    width = max(len(r) for r in values)
    # صف المجموعات (معلومات عامة، التسويق…) فيه «اسم الشركة»، والعناوين الفعلية في الصف الذي تحته
    cols, group, used = [], "", set()
    for c in range(name_col + 1, width):
        group = at(head, c) or group
        label = at(head + 1, c)
        if not label:
            continue
        key = KEYS.get(norm(label)) or "x_" + hashlib.sha256(norm(label).encode()).hexdigest()[:8]
        if key in used:
            raise ValueError("عنوان مكرر: " + label)
        used.add(key)
        cols.append((c, key, label, group))
    if "growth" not in used or "students" not in used:
        raise ValueError("لا عمود «النمو» أو «عدد الطلاب»")
    title = next((clean(x) for r in values[:head] for x in r if clean(x)), clean(sheet))
    month = month_of(sheet, title)
    if not month:
        raise ValueError("لا شهر في اسم الورقة ولا عنوانها")
    rows = []
    for r in range(head + 2, len(values)):
        name = at(r, name_col)
        if name in NONE:
            continue
        cells = {}
        for c, key, _, _ in cols:
            v = at(r, c)
            if v in NONE:
                continue
            if key == "founded":
                y = re.search(r"(1[89]\d\d|20\d\d)", digits(v))
                if not y:
                    continue
                v = y.group(1)
            cells[key] = v
        rows.append({"n": name, "c": cells})
    if not rows:
        raise ValueError("لا شركات في الورقة")
    doc = {"v": 1, "month": month, "sheet": clean(sheet), "title": title, "cols": [[k, l, g] for _, k, l, g in cols], "rows": rows, "sourceUrl": url}
    doc["hash"] = hashlib.sha256(json.dumps(doc, ensure_ascii=False, sort_keys=True).encode()).hexdigest()[:16]
    doc["readAt"] = read_at
    return doc


def pg_text(v):
    """النص الذي يطبعه Postgres لقيمة jsonb، ليُقارن md5 بعد الكتابة."""
    if isinstance(v, dict):
        keys = sorted(v, key=lambda k: (len(k.encode()), k.encode()))
        return "{" + ", ".join(json.dumps(k, ensure_ascii=False) + ": " + pg_text(v[k]) for k in keys) + "}"
    if isinstance(v, list):
        return "[" + ", ".join(pg_text(x) for x in v) + "]"
    return json.dumps(v, ensure_ascii=False)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("dir")
    ap.add_argument("--out", required=True)
    ap.add_argument("--url", required=True)
    ap.add_argument("--have")
    a = ap.parse_args()
    with open(os.path.join(a.dir, "sheets.json"), encoding="utf-8") as f:
        sheets = json.load(f)
    have = {}
    if a.have:
        with open(a.have, encoding="utf-8") as f:
            have = {r["id"]: r.get("hash") for r in json.load(f)}
    read_at = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    docs, failed = {}, 0
    for sid, name in sheets.items():
        try:
            d = parse(load_values(os.path.join(a.dir, sid + ".json")), name, a.url, read_at)
            if d["month"] in docs:
                raise ValueError("شهر مكرر مع ورقة «%s»" % docs[d["month"]]["sheet"])
            docs[d["month"]] = d
            print("قُرئت: %s ← %s، %d شركات، %d عمودًا" % (name, d["month"], len(d["rows"]), len(d["cols"])))
        except (OSError, ValueError) as e:
            failed += 1
            print("فشل: %s (%s)" % (name, e))
    os.makedirs(os.path.join(a.out, "sql"), exist_ok=True)
    with open(os.path.join(a.out, "docs.json"), "w", encoding="utf-8") as f:
        json.dump(docs, f, ensure_ascii=False, indent=1)
    lines = []
    for i, d in sorted(docs.items()):
        path = "sql/%s.sql" % i
        body = json.dumps(d, ensure_ascii=False)
        if "$rc$" in body:
            sys.exit("نص غير متوقع في الملف")
        with open(os.path.join(a.out, path), "w", encoding="utf-8") as f:
            f.write("insert into public.docs (collection, id, data) values ('rivalCompanies','%s',$rc$%s$rc$::jsonb) on conflict (collection, id) do update set data = excluded.data;" % (i, body))
        if have.get(i) != d["hash"]:
            lines.append("\t".join([i, path, hashlib.md5(pg_text(d).encode()).hexdigest(), "تغيّر" if i in have else "جديد"]))
    with open(os.path.join(a.out, "changed.tsv"), "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + ("\n" if lines else ""))
    print("تغيّر: %d من %d%s" % (len(lines), len(docs), "، فشل: %d" % failed if failed else ""))


if __name__ == "__main__":
    main()
