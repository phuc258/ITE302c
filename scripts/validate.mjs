import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sandbox = {window:{}};
runInNewContext(readFileSync(resolve(root, 'data.js'), 'utf8'), sandbox);
const {exams, cards} = sandbox.window.STUDY_DATA;
assert.equal(exams.length, 16);
assert.equal(cards.length, 960);
assert.equal(new Set(cards.map(card => card.id)).size, 960);
assert.equal(cards.filter(card => card.note).length, 9);
for (const exam of exams) {
  const set = cards.filter(card => card.exam === exam.id);
  assert.equal(set.length, 60, exam.id);
  assert.deepEqual([...set.map(card=>card.number)].sort((a,b)=>a-b), Array.from({length:60},(_,index)=>index+1));
}
for (const card of cards) {
  assert.match(card.answer, /^[A-D]+$/);
  assert.equal(new Set(card.answer).size, card.answer.length);
  assert.ok(existsSync(resolve(root, card.image)), card.image);
  assert.equal(card.image.split('/').at(-1), `${card.number}${card.answer}.webp`);
  const [x,y,w,h] = card.crop;
  assert.ok(x>=0 && y>=0 && w>0 && h>0 && x+w<=card.width && y+h<=card.height, card.id);
  for (const [mx,my,mw,mh] of card.masks) assert.ok(mx>=0 && my>=0 && mw>0 && mh>0 && mx+mw<=card.width && my+mh<=card.height,card.id);
  assert.match(card.source, /^https:\/\//);
}
const html = readFileSync(resolve(root,'index.html'),'utf8');
for(const name of ['styles.css','data.js','unique-data.js','app.js','favicon.svg']) assert.ok(html.includes(name));

runInNewContext(readFileSync(resolve(root,'unique-data.js'),'utf8'),sandbox);
const deck=sandbox.window.UNIQUE_DECK;
const identities=JSON.parse(readFileSync(resolve(root,'scripts/dedup-identities.json'),'utf8'));
const byId=new Map(cards.map(card=>[card.id,card]));
const norm=value=>value.toLowerCase().replace(/[^a-z0-9]/g,'');
const key=identity=>JSON.stringify([norm(identity.question),Object.values(identity.options).map(norm).sort(),identity.illustration||'']);
assert.equal(deck.originalCount,960);
assert.equal(deck.uniqueCount,deck.groups.length);
assert.equal(deck.removedCount,960-deck.uniqueCount);
assert.equal(deck.sourceDataSha256,createHash('sha256').update(readFileSync(resolve(root,'data.js'),'utf8').replace(/\r\n/g,'\n')).digest('hex'));
assert.deepEqual(Object.keys(identities).sort(),[...byId.keys()].sort());
const covered=[],signatures=new Set(),representatives=new Set();
for(const [index,group] of deck.groups.entries()) {
  assert.equal(group.number,index+1);
  assert.ok(group.memberIds.includes(group.representativeId));
  assert.ok(!representatives.has(group.representativeId));
  representatives.add(group.representativeId);
  const signature=key(identities[group.representativeId]);
  assert.ok(!signatures.has(signature),'Duplicate question in unique deck');
  signatures.add(signature);
  const answers=new Set();
  for(const id of group.memberIds) {
    assert.ok(byId.has(id));
    assert.equal(key(identities[id]),signature,id);
    const card=byId.get(id),identity=identities[id];
    assert.ok([...card.answer].every(letter=>identity.options[letter]),id);
    answers.add(JSON.stringify([...card.answer].map(letter=>norm(identity.options[letter])).sort()));
    covered.push(id);
  }
  assert.equal(group.answerConflict,answers.size>1);
  if(group.answerConflict) assert.ok(group.studyNote);
  if(group.text) assert.equal(key(group.text),signature);
}
assert.equal(covered.length,960);
assert.equal(new Set(covered).size,960);
// Choice order is immaterial; changed numbers, choices and illustrations remain distinct.
const fixture={question:'Train on 60%?',options:{A:'Yes',B:'No'}};
assert.equal(key(fixture),key({...fixture,options:{A:'No',B:'Yes'}}));
assert.notEqual(key(fixture),key({...fixture,question:'Train on 40%?'}));
assert.notEqual(key(fixture),key({...fixture,options:{A:'Yes',B:'Maybe'}}));
assert.notEqual(key({...fixture,illustration:'plot-a'}),key({...fixture,illustration:'plot-b'}));
console.log(`Validated 16 original sets / 960 source cards, ${deck.uniqueCount} distinct questions, ${deck.removedCount} repeated occurrences, complete provenance and all image paths.`);
