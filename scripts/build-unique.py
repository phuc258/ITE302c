"""Build the extra study deck from a reviewed identity for every source card.

Only this script's output is regenerated. data.js and all original exams remain
untouched. The identity manifest is public so every merge can be inspected.
"""
from pathlib import Path
from collections import defaultdict
import hashlib
import json
import re

ROOT=Path(__file__).resolve().parents[1]

def normalize(text):
    return re.sub(r'[^a-z0-9]','',text.casefold().replace('’',"'"))

def identity_key(identity):
    return (normalize(identity['question']),tuple(sorted(normalize(v) for v in identity['options'].values())),identity.get('illustration',''))

def main():
    source=(ROOT/'data.js').read_text(encoding='utf8')
    data=json.loads(source.removeprefix('window.STUDY_DATA = ').rstrip(';\n'))
    identities=json.loads((ROOT/'scripts/dedup-identities.json').read_text(encoding='utf8'))
    by_id={c['id']:c for c in data['cards']}
    assert set(identities)==set(by_id),'Every source card must be reviewed exactly once.'
    grouped=defaultdict(list)
    for card in data['cards']:
        identity=identities[card['id']]
        assert identity['question'].strip() and len(identity['options'])>=2,card['id']
        assert set(card['answer']).issubset(identity['options']),card['id']
        grouped[identity_key(identity)].append(card)
    groups=[]
    for index,(key,members) in enumerate(grouped.items(),1):
        representative=max(members,key=lambda c:(not bool(c['note']),bool(c.get('text')),-data['cards'].index(c)))
        signatures=defaultdict(list)
        for card in members:
            identity=identities[card['id']]
            signature=tuple(sorted(normalize(identity['options'][letter]) for letter in card['answer']))
            signatures[signature].append(card['id'])
        notes=[]
        if len(signatures)>1:
            notes.append('Các bản nguồn của cùng câu này có đáp án tham khảo không thống nhất sau khi đã đối chiếu nội dung lựa chọn. Đáp án hiện tại thuộc bản đại diện; câu này không tính điểm trong bộ không trùng.')
        if any(card['note'] for card in members):
            notes.append('Một số bản nguồn có ghi chú hoặc lỗi đề. Xem các vị trí xuất hiện và ghi chú của từng bản trước khi chốt đáp án.')
        identity=identities[representative['id']]
        group=dict(id='unique-'+hashlib.sha256(json.dumps(key,ensure_ascii=False).encode()).hexdigest()[:12],number=index,representativeId=representative['id'],memberIds=[c['id'] for c in members],examCount=len(set(c['exam'] for c in members)),studyNote=' '.join(notes),answerConflict=len(signatures)>1,question=identity['question'])
        if not identity.get('illustration'):
            group['text']=dict(question=identity['question'],options=identity['options'])
        groups.append(group)
    result=dict(label='Bộ không trùng',originalCount=len(by_id),uniqueCount=len(groups),removedCount=len(by_id)-len(groups),sourceDataSha256=hashlib.sha256(source.replace('\r\n','\n').encode()).hexdigest(),policy='Cùng nội dung câu hỏi, cùng tập lựa chọn và cùng hình minh họa được gộp, bỏ qua thứ tự A/B/C/D. Khác dữ kiện, lựa chọn hoặc hình được giữ riêng.',groups=groups)
    (ROOT/'unique-data.js').write_text('window.UNIQUE_DECK = '+json.dumps(result,ensure_ascii=False,separators=(',',':'))+';\n',encoding='utf8')
    print(f'{len(by_id)} source cards -> {len(groups)} unique questions; removed {result["removedCount"]} repeats; {sum(g["answerConflict"] for g in groups)} answer conflicts retained as notes.')

if __name__=='__main__':main()
