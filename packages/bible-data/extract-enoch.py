"""Extract historical English chapter texts from local HTML. See snapshots/README.md."""
import gzip
import hashlib
import json
from pathlib import Path
import re
import sys

from lxml import html


def page(name):
    return html.fromstring((Path(sys.argv[1]) / name).read_text(encoding="utf-8"))


def clean(node):
    return " ".join(node.text_content().split())


def secrets():
    doc = page("wiki2.html")
    for note in doc.xpath('//style|//script|//sup[contains(@class,"reference")]'):
        note.drop_tree()
    chapters = []
    for node in doc.xpath("//main//h2|//main//p[@id]"):
        if node.tag == "h2":
            assert node.get("id").split("_")[-1] == str(len(chapters) + 1)
            chapters.append([])
        elif chapters and clean(node):
            # The reader prints consecutive superscript numbers for this work.
            number, text = clean(node).split(" ", 1)
            assert int(number) == len(chapters[-1]) + 1 and text
            chapters[-1].append(text)
    assert len(chapters) == 68 and all(chapters) and sum(map(len, chapters)) == 321
    return chapters


def hebrew():
    # The numbers printed in 22B start twice. Keep the speakers, continuations
    # and the list of names in 48D separate from the numbered paragraphs.
    sections = {}
    numbers = {}
    for i in range(1, 7):
        doc = page(f"ode{i}.html")
        for node in doc.xpath('//*[contains(concat(" ", normalize-space(@class), " "), " wen ")]/*'):
            if node.tag == "h2":
                label = node.get("id").split("-")[0][1:]
                assert label not in sections or label == "18"  # split over two pages
                rows = sections.setdefault(label, [])
                seen = numbers.setdefault(label, [])
            elif node.tag == "p" and not node.get("class"):
                text = clean(node)
                assert text
                marker = re.fullmatch(rf"c{label}(?:p[12])?-b?(\d+)", node.get("id", ""))
                if marker:
                    number = marker[1]
                    seen.append(int(number))
                    if label != "7":  # a single unnumbered reading
                        assert text.startswith(number + " ")
                        text = number + ". " + text[len(number) + 1:]
                rows.append(text)
    labels = [str(i) for i in range(1, 49)]
    labels[47:] = ["48a", "48b", "48c", "48d"]
    labels[21:22] = ["22a", "22b", "22c"]
    labels.insert(15, "15b")
    assert list(sections) == labels and sum(map(len, sections.values())) == 443
    for label, seen in numbers.items():
        expected = [1, 2, 3, 4, *range(1, 9)] if label == "22b" else list(range(1, len(seen) + 1))
        assert seen and seen == expected, label
    return list(sections.values())


data = json.dumps({"2EN": secrets(), "3EN": hebrew()}, ensure_ascii=False, separators=(",", ":"))
dest = Path(__file__).parent / "snapshots/enoch-2-3.json.gz"
with dest.open("wb") as out, gzip.GzipFile(filename="", mode="wb", fileobj=out, mtime=0, compresslevel=9) as gz:
    gz.write(data.encode("utf-8"))
print(dest.name, hashlib.sha256(dest.read_bytes()).hexdigest())
