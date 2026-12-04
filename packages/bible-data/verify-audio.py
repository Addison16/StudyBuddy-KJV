#!/usr/bin/env python3
"""Checks, by listening, where each chapter starts in the shared LibriVox files, and corrects it.

    python3 packages/bible-data/verify-audio.py [path/to/vosk-model]

index-audio.ts places each chapter that shares a file with others at the pause nearest to where its
words should begin. This tool downloads each shared file, runs offline speech recognition (Vosk,
https://alphacephei.com/vosk/, with the small English model) on the seconds after that pause, and
checks the reader says "Chapter N" (or "Psalm N"), or the chapter's first words. When they do not, it
tries the other pauses nearby and keeps the first one that matches. Chapters it cannot confirm keep
their estimate and stay marked "approx", so the app says the start is near the chapter.

Needs: python3 with vosk (pip install vosk), ffmpeg, curl. Rewrites packages/bible-data/audio-librivox.json
and prints how many starts were confirmed, moved, or left approximate.
"""
import gzip, json, os, re, subprocess, sys, tempfile
from concurrent.futures import ProcessPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
INDEX = os.path.join(HERE, 'audio-librivox.json')
KJV = os.path.join(HERE, '..', '..', 'apps', 'server', 'library', 'kjv.json.gz')
MODEL = sys.argv[1] if len(sys.argv) > 1 else os.environ.get('VOSK_MODEL', 'vosk-model-small-en-us-0.15')

ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split()
TENS = 'zero ten twenty thirty forty fifty sixty seventy eighty ninety'.split()
def say(n):
    if n < 20: return ONES[n]
    if n < 100: return TENS[n // 10] + ('' if n % 10 == 0 else ' ' + ONES[n % 10])
    rest = n % 100
    return ONES[n // 100] + ' hundred' + ('' if rest == 0 else ' ' + say(rest))

def words(text):
    return re.sub(r"[^a-z ]", ' ', text.lower()).split()

def first_words(book_text, ch):
    v = book_text[ch - 1]['v'][0]['t']
    t = ''.join(x if isinstance(x, str) else x[0] for x in v)
    return words(t)[:8]

def matches(heard, ch, first):
    h = ' '.join(words(heard))
    n = say(ch)
    if re.search(r'\b(chapter|psalm|psalms|song)\s+' + n + r'\b', h):
        return True
    # Some readers go straight into the text: compare the first words, allowing for old spellings.
    hw = h.split()[:14]
    hits = sum(1 for w in first[:6] if w in hw)
    return hits >= 4

def hear(model, file, start, dur=7.5):
    import vosk
    pcm = subprocess.run(['ffmpeg', '-v', 'error', '-ss', str(max(0, start)), '-t', str(dur), '-i', file, '-ac', '1', '-ar', '16000', '-f', 's16le', '-'], capture_output=True).stdout
    r = vosk.KaldiRecognizer(model, 16000)
    r.AcceptWaveform(pcm)
    return json.loads(r.FinalResult())['text']

def gaps_of(file):
    out = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', file, '-af', 'silencedetect=noise=-38dB:d=0.35', '-f', 'null', '-'], capture_output=True, text=True).stderr
    g, start = [], 0.0
    for line in out.split('\n'):
        a = re.search(r'silence_start: ([\d.]+)', line)
        if a: start = float(a.group(1))
        b = re.search(r'silence_end: ([\d.]+) \| silence_duration: ([\d.]+)', line)
        if b: g.append(start + float(b.group(2)) / 2)
    return g

def check_file(job):
    import vosk
    vosk.SetLogLevel(-1)
    url, items = job  # items: [(key, ch, s, first)]
    model = vosk.Model(MODEL)
    tmp = tempfile.mktemp(suffix='.mp3')
    subprocess.run(['curl', '-sfL', '-m', '900', '--retry', '4', '-o', tmp, url], check=True)
    gaps = gaps_of(tmp)
    out = []
    for key, ch, s, first in items:
        tried = sorted(set([s] + [g for g in gaps if abs(g - s) <= 120]), key=lambda g: abs(g - s))[:14]
        found = None
        for cand in tried:
            if matches(hear(model, tmp, cand - 0.2), ch, first):
                found = round(cand, 1)
                break
        out.append((key, found))
    os.remove(tmp)
    return out

def main():
    idx = json.load(open(INDEX))
    kjv = json.loads(gzip.open(KJV).read())
    jobs = {}
    for book, lst in idx['chapters'].items():
        for i, e in enumerate(lst):
            if 's' in e:
                jobs.setdefault(e['u'], []).append(((book, i), i + 1, e['s'], first_words(kjv['text'][book], i + 1)))
    print(f'Listening at {sum(len(v) for v in jobs.values())} chapter starts in {len(jobs)} files...', flush=True)
    confirmed = moved = left = 0
    with ProcessPoolExecutor(max_workers=int(os.environ.get('WORKERS', '8'))) as pool:
        for n, res in enumerate(pool.map(check_file, jobs.items()), 1):
            for (book, i), found in res:
                lst = idx['chapters'][book]
                e = lst[i]
                if found is None:
                    e['approx'] = 1
                    left += 1
                    continue
                if abs(found - e['s']) > 0.5:
                    moved += 1
                else:
                    confirmed += 1
                e['s'] = found
                e.pop('approx', None)
                if i > 0 and lst[i - 1]['u'] == e['u']:
                    lst[i - 1]['e'] = found
            if n % 20 == 0:
                print(f'  {n} of {len(jobs)} files', flush=True)
    idx['checked'] = {'confirmed': confirmed, 'moved': moved, 'approx': left}
    json.dump(idx, open(INDEX, 'w'), separators=(',', ':'))
    print(f'Confirmed {confirmed}, moved and confirmed {moved}, left approximate {left}.')

if __name__ == '__main__':
    main()
