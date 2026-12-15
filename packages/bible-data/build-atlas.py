"""Rebuild the offline indexes from the four pinned, public data files in docs/history.md.
Usage: python3 packages/bible-data/build-atlas.py /path/to/source-files
No network calls and no changes to Bible text.
"""
import csv
import hashlib
import json
import re
import sys
from pathlib import Path

src = Path(sys.argv[1])
out = Path(__file__).resolve().parents[2] / 'apps/web/src/atlas'
hashes = {
    'people': '3b250b9effb71a5b99ee0aa73dd650fc5e441242c509a4cd781dee55b0507448',
    'verses': '5cc1282fa32a96c2f06f10e68dceb7c4696971a1254e25a8b7eed69745c36542',
    'events': 'dfc50b7486fceb2979e576ba8654aa16ceb7484415775319e9bdd284ef4033ba',
    'met': '99d96fda7b978afd491516022bc4ad7f1e8d8ccf2620ebdf7827457071a1d288',
}


def checked(name):
    path = src / name
    with path.open('rb') as file:
        digest = hashlib.file_digest(file, 'sha256').hexdigest()
    if digest != hashes[name]:
        raise ValueError(f'{name} changed. Review the upstream data before updating its digest.')
    return path


def load(name):
    with checked(name).open(encoding='utf8') as file:
        return {item['id']: item['fields'] for item in json.load(file)}


def write(name, rows):
    with (out / (name + '.json')).open('w', encoding='utf8') as file:
        file.write('[\n' + ',\n'.join(json.dumps(row, ensure_ascii=False, separators=(',', ':')) for row in rows) + '\n]\n')
    print(name, len(rows))


# Theographic adaptations are CC BY-SA 4.0. See NOTICE and docs/history.md.
def scripture():
    verses = load('verses')
    books = list(dict.fromkeys(v['osisRef'].split('.')[0] for v in verses.values()))
    assert len(books) == 66 and len(verses) == 31102
    ids = {}
    for key, verse in verses.items():
        book, chapter, number = verse['osisRef'].split('.')
        ids[key] = (books.index(book) + 1) * 1000000 + int(chapter) * 1000 + int(number)

    people = load('people')
    directory = []
    for person in people.values():
        number = person['personID']
        # Skip a city indexed as a person, and keep the creation and incarnation
        # accounts distinct from ordinary parent links. Heli's link to Mary is inferred.
        if number in (925, 1324):
            continue

        def links(field):
            return [people[k]['personID'] for k in person.get(field, []) if people[k]['personID'] not in (925, 1324)]

        name = person['displayTitle'].strip().replace('Portius Festus', 'Porcius Festus')
        aliases = person.get('alsoCalled', '')
        refs = sorted({ids[k] for k in person['verses']})
        if number == 905:
            refs = [40001016, 40001018, 42003023, 43001014]
            aliases = 'Jesus,Christ,Messiah,Emmanuel'
        if number == 2431:  # keep Deuel tags out of the Jethro entry
            aliases = ''
            refs = [v for v in refs if v // 1000000 != 4]
        fathers = [] if number == 1938 else links('father')
        directory.append([number, name, aliases, fathers, links('mother'), links('partners'), refs[:4]])
    write('families', sorted(directory))

    events = []
    for row in sorted(load('events').values(), key=lambda v: v['sortKey']):
        year = int(re.match(r'-?\d+', row['startDate'])[0])
        # Theographic uses astronomical year numbering. The interface has no year zero.
        year = year if year > 0 else year - 1
        first = ids[row['verses'][0]]
        end = first
        for key in row['verses'][1:]:
            if ids[key] != end + 1 or ids[key] // 1000 != first // 1000:
                break
            end += 1
        events.append([row['eventID'], year, row['title'].strip(), first, end, int(row.get('rangeFlag', False))])
    write('events', events)


def filing_year(label):
    # The Met's numeric fields can disagree with the public date label.
    # Match the civil component first, even for "AH 417/1026" and "383 AH/993".
    civil = re.search(r'\bAH(?:\s+\d+)?\s*/\s*(\d{3,4})\b', label, re.I)
    if civil:
        return int(civil[1])
    direct = re.match(r'(?:(?:possibly|probably|ca\.?)\s*)*(\d{3,4})\b', label, re.I)
    if direct:
        return int(direct[1]) * (-1 if re.search(r'B\.?C', label) else 1)
    century = re.search(r'\b(\d{1,2})(?:st|nd|rd|th)\b', label)
    if century:
        prefix = label[:century.start()]
        offset = (76 if 'late' in prefix else 51 if 'second half' in prefix
                  else 26 if 'mid' in prefix else 1)
        return (int(century[1]) - 1) * 100 + offset
    if label == 'late 1100s':
        return 1175
    raise ValueError(f'Unrecognized museum date {label!r}')


def collection():
    # Selected CC0 object metadata. Keep the curatorial date label intact.
    # Numeric fields are filing keys and some encode centuries as single years.
    seen = set()
    records = []
    with checked('met').open(encoding='utf-8-sig', newline='') as file:
        for row in csv.DictReader(file):
            if row['Is Public Domain'] != 'True' or not row['Object Date']:
                continue
            title = ' '.join(row['Title'].split())
            label = ' '.join(row['Object Date'].split())
            kind = row['Object Name']
            num = int(row['Object ID'])
            if num in (327384, 327069, 544816, 553841, 559816, 559840) or not row['Object Begin Date']:
                continue
            year = int(row['Object Begin Date'])
            category = ''
            if kind.startswith('Cuneiform') and -3900 <= year <= -300:
                if re.search('unidentified|unsupported|uninscribed|see also|^cuneiform tablet[ .]*$', title, re.I):
                    continue
                if not re.search(r'\b\d{3,4}\b', label) or 'BC' not in label:
                    continue
                category = 'Clay records'
            elif row['Department'] == 'Egyptian Art' and -3000 <= year <= -100:
                if not re.search(r'ostrac|papyrus', title, re.I) or not re.search(
                        r'letter|account|scribe|receipt|register|contract|prayer|decree|praise|list of|hymn|report|exercise|document|chapter|writing', title, re.I):
                    continue
                category = 'Egyptian writing'
            elif (row['Department'] == 'Islamic Art' and 650 <= year <= 1880 and 'manuscript' in kind.lower()
                  and re.search('qur.an', title, re.I) and not re.search('cover|stand|case|binding', title, re.I)):
                category = 'Islam'
            elif num in (466569, 467422, 468539, 469824, 469985, 470122, 472538, 472539, 473396,
                         474236, 477148, 478665, 693765, 773026, 466622, 466623, 466624, 466773, 474998):
                category = 'Bible manuscripts'
            if not category:
                continue
            year = filing_year(label)
            period = row['Period'] or row['Culture'] or row['Country']
            key = (category, title, label, period)
            if key in seen:
                continue
            seen.add(key)
            records.append([num, category, year, label, title, period])
    write('collection', sorted(records, key=lambda r: (r[2], r[0])))


scripture()
collection()
