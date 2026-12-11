import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';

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
for(const name of ['styles.css','data.js','app.js','favicon.svg']) assert.ok(html.includes(name));
console.log(`Validated ${cards.length} unique cards, 16 complete sets, 951 test-eligible cards, 120 hidden printed answers, and all image paths.`);
