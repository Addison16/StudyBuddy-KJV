"""Rebuild the public-domain study texts from local source pages, never during install.
See snapshots/README.md. Python 3, beautifulsoup4 and lxml.
"""
import gzip
import json
from pathlib import Path
import re
import sys

from bs4 import BeautifulSoup

source = Path(sys.argv[1])
out = Path(__file__).resolve().parent / "snapshots"


def page(name):
    return BeautifulSoup((source / (name + ".html")).read_text(encoding="utf-8"), "lxml")


def clean(text):
    return " ".join(text.replace("\u200b", "").split())


def esther():
    doc = page("estW")
    for note in doc.select("style, .wst-marginnote, .pagenum"):
        note.decompose()
    for initial in doc.select(".dropinitial"):
        initial.replace_with(initial.img["alt"])
    chapters = [[] for _ in range(7)]
    for marker in doc.select("span.wst-verse"):
        ch, verse = map(int, marker["id"].split(":"))
        row = chapters[ch - 10]
        assert verse == len(row) + (4 if ch == 10 else 1)
        p = marker.parent
        marker.decompose()
        text = re.sub("[*†‡‖]", "", p.get_text())
        text = text.replace("ſ", "s").replace("⁊", "and").replace("whõ", "whom").replace("cõm", "comm")
        row.append(clean(text))
    assert list(map(len, chapters)) == [10, 12, 6, 18, 19, 16, 24]
    return chapters


def ccel(prefix, count):
    chapters = []
    for n in range(1, count + 1):
        doc = page(f"{prefix}{n}")
        # In a few files unclosed paragraphs make the next item a child.
        rows = []
        for item in reversed(doc.ol.select("li")):
            rows.append(clean(item.get_text()))
            item.decompose()
        assert not clean(doc.ol.get_text())
        chapters.append(rows[::-1])
    return chapters


def enoch():
    # Charles prints 92 before 91, and divides 91 across two pages.
    chapters = [[] for _ in range(108)]
    order = [*range(1, 91), 92, 91, 93, 91, *range(94, 109)]
    for index, n in enumerate(order, 1):
        body = page(f"enst{index}").select_one("article.prose .contents")
        for mark in body.select("a, span, div.not-prose"):
            if re.fullmatch(r"p\. \d+|\[paragraph continues\]|", clean(mark.get_text())):
                mark.decompose()
        for br in body.select("br"):
            br.replace_with(" ")
        # Charles prints the Ethiopic (E) and Greek (Gg) readings in parallel.
        # The table spills into adjacent elements. Keep both readings, labelled.
        if n in [22, 27, 32]:
            body.h3.decompose()
            text = clean(body.get_text(" ")).replace("G g ", "Gg ")
            readings = re.split(r"(?=\b(?:E|Gg) )", text)
            chapters[n - 1] = [r.strip() for r in readings if r.strip()]
            assert sum(t.startswith("E ") for t in chapters[n - 1]) == {22: 4, 27: 1, 32: 2}[n]
            continue
        # Part of chapter 5 runs outside the paragraph markup.
        if n == 5:
            body.h3.decompose()
            text = re.sub(r"\b([6-7]?) ?([a-j]) \.", r"\1\2.", clean(body.get_text(" ")))
            chapters[4] = re.split(r" (?=\d[a-d]?[. ])", text)
            continue
        for p in body.select("p"):
            if index == 91 and not chapters[n - 1] and not clean(p.get_text()).startswith("1."):
                continue
            text = clean(p.get_text())
            if text and not re.match(r"^\(?[IVXLC]{2,}[.\-]", text):
                chapters[n - 1].append(text)
    # Use verse boundaries for the Jude comparison instead of Charles's line breaks.
    chapters[0] = re.split(r" (?=[1-9]\. )", " ".join(chapters[0]))
    assert len(chapters[0]) == 9 and chapters[0][8].startswith("9. And behold")
    # Put 91:12–17 before 91:18–19 in the chapter picker, retaining Charles’s labels.
    rows = chapters[90]
    end = next(i for i, row in enumerate(rows) if row.startswith("18."))
    split = next(i for i, row in enumerate(rows) if row.startswith("12."))
    chapters[90] = rows[:end] + rows[split:] + rows[end:split]
    return chapters


def save(name, data):
    for key, chapters in data.items():
        assert all(ch and all(ch) for ch in chapters)
        assert len({tuple(ch) for ch in chapters}) == len(chapters)
        print(key, len(chapters), sum(map(len, chapters)), sum(len(t) for c in chapters for t in c))
    raw = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode()
    with gzip.GzipFile(filename="", fileobj=(out / (name + ".json.gz")).open("wb"),
                       mode="wb", mtime=0) as f:
        f.write(raw)


if __name__ == "__main__":
    save("esther-1611", {"ESG": esther()})
    save("other-writings", {"ENO": enoch(), "JUB": ccel("jubc", 50), "JSH": ccel("jasc", 91)})
