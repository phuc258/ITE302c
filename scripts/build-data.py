"""Build a browser-local dataset without copying private working files."""
from pathlib import Path
import json
import re
import numpy as np
from PIL import Image
from rapidfuzz import fuzz, process

ROOT = Path(__file__).resolve().parents[1]
support = ROOT/'_Ho_tro'
bank = json.loads((support/'Ngan_hang_doi_chieu.json').read_text(encoding='utf8'))
bank_by_source = {row['source']:row for row in bank}
# Reuse only the pure parsing helpers from the preparation tool.
helpers = {'__file__':str(support/'match_answers.py')}
exec((support/'match_answers.py').read_text(encoding='utf8').split('\nfor folder in sorted(ROOT.glob')[0], helpers)
parse_text, norm = helpers['parse'], helpers['norm']
bank_questions = [norm(row['question']) for row in bank]


def transcription(raw, entry):
    if not raw or entry.get('note'):
        return None
    question, observed, _ = parse_text(raw)
    candidate = bank_by_source.get(entry.get('source'))
    if not candidate:
        found = process.extractOne(norm(question), bank_questions, scorer=fuzz.ratio)
        if not found or found[1] < 65:
            return None
        candidate = bank[found[2]]
    if re.search(r'scatter\s*plot|following\s+(?:image|chart|graph|table)|diagram',candidate['question'],re.I):
        return None
    canonical = candidate['options']
    if not 2 <= len(canonical) <= 4:
        return None
    matched = {}
    used = set()
    for label, value in observed.items():
        if label not in canonical or not norm(value):
            continue
        scores = process.extract(norm(value), {k:norm(v) for k,v in canonical.items()}, scorer=fuzz.ratio, limit=2)
        if scores and scores[0][1] >= 77 and (len(scores)<2 or scores[0][1]-scores[1][1] >= 12):
            key = scores[0][2]
            if key in used:
                return None
            matched[label] = canonical[key]
            used.add(key)
    if len(matched) == len(canonical)-1:
        labels = set(canonical)-set(matched)
        remaining = set(canonical)-used
        if len(labels)==len(remaining)==1:
            label, key = labels.pop(), remaining.pop()
            # Do not replace a visibly different, complete option with a bank variant.
            if observed.get(label) and len(norm(observed[label]))>12 and fuzz.ratio(norm(observed[label]),norm(canonical[key]))<60:
                return None
            matched[label] = canonical[key]
    if len(matched) != len(canonical):
        return None
    if not set(entry['answer']).issubset(matched):
        return None
    return dict(question=candidate['question'],options={key:matched[key] for key in sorted(matched)})


def image_layout(path, exam):
    with Image.open(path) as image:
        rgb = np.asarray(image.convert('RGB')).astype(np.int16)
    height, width = rgb.shape[:2]
    dark = rgb.min(axis=2) < 125
    masks = []
    if exam == 'ITE302c_SP26_FE':
        color = (rgb[:, :, 0] > 125) & (rgb[:, :, 0] > rgb[:, :, 1] * 1.4) & (rgb[:, :, 0] > rgb[:, :, 2] * 1.35)
        color[int(height * .23):] = False
    elif exam == 'ITE302c_SU26_FE':
        color = (rgb[:, :, 1] > 70) & (rgb[:, :, 1] > rgb[:, :, 0] * 1.25) & (rgb[:, :, 1] > rgb[:, :, 2] * 1.15)
        color[:int(height * .65)] = False
    else:
        color = np.zeros((height, width), dtype=bool)
    if color.sum() > 20:
        ys, xs = np.where(color)
        rect = [max(0, int(xs.min())-12), max(0, int(ys.min())-10), min(width, int(xs.max())+13), min(height, int(ys.max())+11)]
        masks.append([rect[0], rect[1], rect[2]-rect[0], rect[3]-rect[1]])
        dark[rect[1]:rect[3], rect[0]:rect[2]] = False
    left = 0
    red = (rgb[:, :, 0] > 130) & (rgb[:, :, 1] < 110) & (rgb[:, :, 2] < 110)
    columns = np.flatnonzero(red.sum(axis=0) > height * .5)
    if len(columns):
        divider = int(columns[len(columns)//2])
        if width * .3 < divider < width * .6:
            lcount = dark[100:height-80, :divider-10].sum()
            rcount = dark[100:height-80, divider+10:].sum()
            if lcount < rcount * .18:
                left = divider + 12
    top = min(280, int(height * .27)) if exam.startswith('ITE302c_SU26') else 0
    if exam == 'ITE302c_SP26_FE':
        top = min(180, int(height * .20))
    dark[:top] = False
    dark[:, :left] = False
    # Logos are excluded only from the framing calculation, never from source files.
    dark[max(0, height-100):, max(left, width-220):] = False
    if left == 0:
        dark[max(0, height-65):, :120] = False
    ys, xs = np.where(dark)
    if len(xs):
        x1, y1 = max(left, int(xs.min())-24), max(top, int(ys.min())-24)
        x2, y2 = min(width, int(xs.max())+25), min(height, int(ys.max())+25)
        crop = [x1, y1, x2-x1, y2-y1]
    else:
        crop = [0, 0, width, height]
    return dict(width=width, height=height, crop=crop, masks=masks)


exams = []
cards = []
terms = {'SP': 'Spring', 'SU': 'Summer', 'FA': 'Fall'}
folders = sorted(ROOT.glob('ITE302c_*'), reverse=True)
def sort_key(folder):
    _, semester, _, *retake = folder.name.split('_')
    return (int(semester[2:]), {'SP':0, 'SU':1, 'FA':2}[semester[:2]], bool(retake))
for folder in sorted(folders, key=sort_key, reverse=True):
    if not folder.is_dir():
        continue
    answers = json.loads((folder/'Doi_chieu_dap_an.json').read_text(encoding='utf8'))
    mappings = json.loads((folder/'Ten_tep_goc.json').read_text(encoding='utf8'))
    ocr = json.loads((folder/'OCR.json').read_text(encoding='utf8')) if (folder/'OCR.json').exists() else {}
    windows_ocr = json.loads((folder/'Windows_OCR.json').read_text(encoding='utf8')) if (folder/'Windows_OCR.json').exists() else {}
    original_names = {m['renamed']: m['original'] for m in mappings}
    _, term, _, *retake = folder.name.split('_')
    label = f'{term} · FE' + (' · Thi lại' if retake else '')
    source = (folder/'Nguon.txt').read_text(encoding='utf-8-sig').splitlines()[0]
    exams.append(dict(id=folder.name, label=label, term=f'{terms[term[:2]]} 20{term[2:]}', retake=bool(retake), count=60, source=source))
    for path in sorted(folder.glob('*.webp'), key=lambda p:int(re.match(r'\d+',p.name)[0])):
        number = int(re.match(r'\d+', path.name)[0])
        entry = answers[str(number)]
        raw = ocr.get(original_names[path.name], windows_ocr.get(path.name,''))
        search = re.sub(r'(?im)^.*(?:D[aá]p\s*[aá]n|ITE302c|Kizspy).*$', '', raw)
        candidate = entry.get('candidate', {})
        question = candidate.get('question', entry.get('question', ''))
        card = dict(id=f'{folder.name}:{number}', exam=folder.name, number=number, image=f'{folder.name}/{path.name}', answer=entry['answer'], note=entry.get('note',''), method=entry.get('method','Đáp án tham khảo'), source=entry.get('source',source), search=(question+' '+search).strip())
        clean_text = transcription(raw,entry)
        if clean_text:
            card['text'] = clean_text
            card['search'] = clean_text['question']+' '+' '.join(clean_text['options'].values())
        card.update(image_layout(path,folder.name))
        cards.append(card)
assert len(exams) == 16 and len(cards) == 960
(ROOT/'data.js').write_text('window.STUDY_DATA = '+json.dumps(dict(exams=exams,cards=cards),ensure_ascii=False,separators=(',',':'))+';\n',encoding='utf8')
print(f'Built {len(cards)} cards in {len(exams)} sets; {sum(bool(c["masks"]) for c in cards)} printed answer regions hidden; {sum(bool(c.get("text")) for c in cards)} readable text cards.')
