/* ITE302c study room — no account, network request or framework required. */
(() => {
  'use strict';
  const DATA = window.STUDY_DATA;
  const UNIQUE = window.UNIQUE_DECK;
  const $ = id => document.getElementById(id);
  const STORAGE_KEY = 'ite302c-study-v1';
  const cardsById = new Map(DATA.cards.map(card => [card.id, card]));
  const examsById = new Map(DATA.exams.map(exam => [exam.id, exam]));
  const uniqueIds = new Set(UNIQUE.groups.map(group=>group.representativeId));
  const uniqueGroups = new Map(UNIQUE.groups.map(group=>[group.representativeId,group]));
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const icon = name => `<svg aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const normalize = value => String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/đ/g, 'd');
  const sameAnswer = (selected, answer) => [...selected].sort().join('') === answer;
  const shuffled = items => {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {}; } catch { /* A damaged save must not prevent studying. */ }
  const validProgress = Object.fromEntries(Object.entries(saved.progress || {}).filter(([id, value]) => cardsById.has(id) && ['known', 'learning'].includes(value)));
  const state = {
    examId: ['all','unique'].includes(saved.examId) || examsById.has(saved.examId) ? saved.examId : 'unique',
    mode: 'cards', filter: 'all', query: '', queue: [], index: 0,
    flipped: false, selected: [], checked: false, reviewIds: null, view:'text',
    progress: validProgress,
    stars: new Set(Array.isArray(saved.stars) ? saved.stars.filter(id => cardsById.has(id)) : []),
    attempts: Array.isArray(saved.attempts) ? saved.attempts.slice(-20) : [],
    theme: saved.theme === 'dark' ? 'dark' : 'light',
    test: null, results: null
  };
  document.body.classList.toggle('dark', state.theme === 'dark');
  DATA.cards.forEach(card => { card.searchIndex = normalize(`${card.search} ${card.number} ${examsById.get(card.exam).label}`); });
  let toastTimer;
  let storageWarned = false;
  let pendingConfirmation = null;

  function confirmAction(message,action) {
    pendingConfirmation = action;
    $('confirm-message').textContent = message;
    $('confirm-dialog').showModal();
    $('confirm-cancel').focus();
  }

  function toast(message) {
    clearTimeout(toastTimer);
    $('toast').textContent = message;
    $('toast').hidden = false;
    toastTimer = setTimeout(() => { $('toast').hidden = true; }, 2800);
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({examId: state.examId, progress: state.progress, stars: [...state.stars], attempts: state.attempts.slice(-20), theme: state.theme}));
    } catch {
      if (!storageWarned) { toast('Trình duyệt không cho lưu tiến độ. Bạn vẫn có thể học trong phiên này.'); storageWarned = true; }
    }
  }

  function filteredCards() {
    const query = normalize(state.query.trim());
    return DATA.cards.filter(card =>
      (state.reviewIds ? state.reviewIds.includes(card.id) : state.examId === 'unique' ? uniqueIds.has(card.id) : state.examId === 'all' || card.exam === state.examId) &&
      (!query || normalize(`${card.searchIndex} ${uniqueGroup(card)?.question || ''} ${Object.values(uniqueGroup(card)?.text?.options || {}).join(' ')}`).includes(query)) &&
      (state.filter === 'all' ||
       state.filter === 'known' && state.progress[card.id] === 'known' ||
       state.filter === 'learning' && state.progress[card.id] !== 'known' ||
       state.filter === 'starred' && state.stars.has(card.id) ||
       state.filter === 'notes' && Boolean(studyNote(card)))
    );
  }

  function resetCard() {
    state.flipped = false;
    state.checked = false;
    state.selected = state.test ? [...(state.test.answers[currentCard()?.id] || [])] : [];
  }

  function rebuildQueue(keepCurrent = false) {
    const id = keepCurrent ? currentCard()?.id : null;
    state.queue = filteredCards();
    if (state.reviewIds) state.queue.sort((a,b) => state.reviewIds.indexOf(a.id) - state.reviewIds.indexOf(b.id));
    else if (state.examId === 'unique') state.queue.sort((a,b) => uniqueGroups.get(a.id).number - uniqueGroups.get(b.id).number);
    state.index = keepCurrent ? Math.max(0, state.queue.findIndex(card => card.id === id)) : 0;
    resetCard();
  }

  function activeQueue() { return state.test ? state.test.cards : state.queue; }
  function currentCard() { return activeQueue()[state.index]; }
  function uniqueGroup(card) { return state.examId === 'unique' ? uniqueGroups.get(card.id) : null; }
  function studyNote(card) { return [card.note,uniqueGroup(card)?.studyNote].filter(Boolean).join(' '); }
  function studyText(card) { return uniqueGroup(card)?.text || card.text; }
  function cardNumber(card) { return uniqueGroup(card)?.number || card.number; }

  function questionSvg(card) {
    const [x, y, w, h] = card.crop;
    return `<svg class="question-svg" viewBox="${x} ${y} ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="Câu ${card.number}, ${escapeHtml(examsById.get(card.exam).label)}. Các lựa chọn ở trong ảnh."><image href="${encodeURI(card.image)}" width="${card.width}" height="${card.height}"/>${card.masks.map(rect => `<rect x="${rect[0]}" y="${rect[1]}" width="${rect[2]}" height="${rect[3]}" fill="white"/>`).join('')}</svg>`;
  }

  function renderLibrary() {
    const uniqueActive=state.examId==='unique'&&!state.reviewIds;
    $('unique-deck').classList.toggle('active',uniqueActive);
    $('unique-deck').setAttribute('aria-pressed',String(uniqueActive));
    $('unique-deck').disabled=Boolean(state.test);
    $('unique-count').textContent=UNIQUE.uniqueCount;
    $('all-exams').classList.toggle('active', state.examId === 'all' && !state.reviewIds);
    $('all-exams').disabled = Boolean(state.test);
    $('all-exams').setAttribute('aria-pressed', String(state.examId === 'all' && !state.reviewIds));
    $('exam-list').innerHTML = DATA.exams.map(exam => {
      const known = DATA.cards.filter(card => card.exam === exam.id && state.progress[card.id] === 'known').length;
      const active = state.examId === exam.id && !state.reviewIds;
      return `<button class="exam-button ${active ? 'active' : ''}" data-exam="${exam.id}" ${state.test ? 'disabled' : ''} aria-pressed="${active}"><span class="set-dot"></span><span>${escapeHtml(exam.label)}</span><span class="exam-mini-progress">${known}/60</span></button>`;
    }).join('');
    const known = Object.values(state.progress).filter(value => value === 'known').length;
    $('global-known').textContent = known;
    $('global-progress').style.width = `${known / DATA.cards.length * 100}%`;
  }

  function renderMap() {
    const queue = activeQueue();
    $('question-grid').innerHTML = queue.map((card, index) => {
      const status = state.test ? state.test.answers[card.id]?.length ? 'answered' : '' : state.progress[card.id] || '';
      const label = state.test || state.reviewIds || state.examId === 'all' ? index + 1 : cardNumber(card);
      return `<button class="${status} ${index === state.index ? 'current' : ''} ${studyNote(card) ? 'noted' : ''}" data-index="${index}" ${index === state.index ? 'aria-current="true"' : ''} title="${escapeHtml(examsById.get(card.exam).label)} · Câu ${card.number}" aria-label="Đi đến câu ${label}, nguồn ${escapeHtml(examsById.get(card.exam).label)}, câu ${card.number}">${label}</button>`;
    }).join('');
    $('map-description').textContent = state.test ? `${Object.values(state.test.answers).filter(answer => answer.length).length}/${queue.length} câu đã chọn` : `${queue.length} câu trong danh sách`;
  }

  function renderHeader() {
    const exam = examsById.get(state.examId);
    const unique=state.examId==='unique';
    $('breadcrumb-set').textContent = state.reviewIds ? 'Ôn lại bài kiểm tra' : unique ? 'Bộ không trùng' : exam?.label || 'Tất cả bộ đề';
    $('set-title').textContent = state.reviewIds ? 'Nhớ kỹ hơn một lần nữa.' : unique ? 'Học một lần, đủ nội dung.' : exam ? `${exam.label}` : 'Ôn chắc từng câu.';
    $('set-subtitle').textContent = state.reviewIds ? 'Tập trung vào những câu vừa làm, theo đúng thứ tự bài kiểm tra.' : unique ? `${UNIQUE.uniqueCount} câu khác nhau từ 16 đề · Đã gộp ${UNIQUE.removedCount} lượt lặp.` : exam ? `${exam.term} · 60 câu hỏi · Học theo nhịp của bạn.` : '16 bộ đề · 960 câu hỏi · Học theo nhịp của bạn.';
    $('pool-count').textContent = activeQueue().length;
    document.title = `${state.reviewIds ? 'Ôn lại' : unique ? 'Bộ không trùng' : exam?.label || 'Tất cả đề'} — ITE302c`;
    document.querySelectorAll('[data-mode]').forEach(button => {
      const active = button.dataset.mode === state.mode;
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
      button.disabled = Boolean(state.test) && !active;
    });
    $('status-filter').value = state.filter;
    $('search').disabled = Boolean(state.test);
    $('status-filter').disabled = Boolean(state.test);
    $('shuffle-button').disabled = Boolean(state.test) || state.mode === 'test';
    $('notes-button').disabled = Boolean(state.test);
    $('notes-button').querySelector('span').textContent = unique ? UNIQUE.groups.filter(group=>studyNote(cardsById.get(group.representativeId))).length : DATA.cards.filter(card=>card.note).length;
    $('source-link').href = currentCard() ? examsById.get(currentCard().exam).source : exam?.source || 'https://fuexam.me/forums/ite302c.213/';
    $('review-banner').hidden = !state.reviewIds;
    if (state.reviewIds) $('review-banner').innerHTML = `Đang ôn lại ${state.reviewIds.length} câu từ bài kiểm tra. <button id="leave-review">Trở về bộ đề</button>`;
  }

  function renderBack(card) {
    const note=studyNote(card),group=uniqueGroup(card);
    const occurrences=group ? `<details class="source-occurrences"><summary>Xuất hiện ${group.memberIds.length} lần trong ${group.examCount} đề · Xem vị trí</summary><ul>${group.memberIds.map(id=>{const source=cardsById.get(id);return `<li><button data-open-origin="${id}">${escapeHtml(examsById.get(source.exam).label)} · Câu ${source.number}</button><span>Đáp án bản gốc: ${source.answer}${source.note?' · Có ghi chú':''}</span></li>`;}).join('')}</ul></details>` : '';
    $('card-back').innerHTML = `<span class="answer-eyebrow">ĐÁP ÁN THAM KHẢO</span><div class="answer-letters">${[...card.answer].map(letter => `<span>${letter}</span>`).join('')}</div><p class="answer-caption">Câu ${cardNumber(card)}${card.answer.length > 1 ? ` · ${card.answer.length} lựa chọn` : ''}</p>${note ? `<div class="note-box"><strong>Câu này cần lưu ý</strong>${escapeHtml(note)}</div>` : ''}<p class="answer-meta">${escapeHtml(card.method)}</p>${occurrences}<div class="answer-links"><a href="${escapeHtml(card.source)}" target="_blank" rel="noopener noreferrer">Nguồn tham khảo</a><a href="${encodeURI(card.image)}" target="_blank" rel="noopener noreferrer">Xem ảnh gốc</a></div>`;
  }

  function renderAnswerArea() {
    const card = currentCard();
    if (!card) return;
    const test = Boolean(state.test);
    const show = state.mode === 'learn' || test;
    $('answer-area').hidden = !show;
    if (!show) return;
    if (studyNote(card) && !test) {
      $('answer-area').innerHTML = `<div class="note-box"><strong>Câu có ghi chú · Không tính điểm</strong>Đề hoặc nguồn đáp án có điểm cần kiểm tra. Hãy tự trả lời, rồi xem đáp án tham khảo cùng ghi chú.</div><div class="answer-action-row"><button class="primary-button" data-action="reveal-note">${state.flipped ? 'Trở lại câu hỏi' : 'Xem đáp án và ghi chú'}</button></div>`;
      return;
    }
    const correct = state.checked && sameAnswer(state.selected, card.answer);
    const count = card.answer.length;
    const text=studyText(card);
    const labels = text ? Object.keys(text.options) : ['A','B','C','D'];
    $('answer-area').innerHTML = `<p class="answer-instruction">${count > 1 ? `Chọn ${count} đáp án phù hợp.` : 'Chọn một đáp án phù hợp.'}${test ? '' : ' Bạn có thể dùng phím 1–4.'}</p><div class="answer-options" role="group" aria-label="Lựa chọn đáp án">${labels.map((letter,index) => {
      let classes = state.selected.includes(letter) ? 'selected' : '';
      if (state.checked && card.answer.includes(letter)) classes = 'correct';
      else if (state.checked && state.selected.includes(letter)) classes = 'incorrect';
      return `<button data-choice="${letter}" class="${classes}" aria-pressed="${state.selected.includes(letter)}" aria-label="Đáp án ${letter}, phím ${index+1}" ${state.checked ? 'disabled' : ''}>${letter}</button>`;
    }).join('')}</div><div class="answer-action-row"><span class="feedback ${state.checked ? correct ? 'correct' : 'incorrect' : ''}" role="status">${state.checked ? correct ? 'Chính xác! Thêm một câu đã nhớ.' : `Chưa đúng. Đáp án tham khảo: ${[...card.answer].join(', ')}.` : test ? 'Đáp án được giữ lại khi chuyển câu.' : 'Chọn xong, nhấn Kiểm tra.'}</span>${test ? `<button class="primary-button" data-action="test-next">${state.index === state.test.cards.length-1 ? 'Nộp bài' : 'Câu tiếp theo'}</button>` : state.checked ? '<button class="primary-button" data-action="next">Tiếp tục</button>' : `<button class="primary-button" data-action="check" ${state.selected.length ? '' : 'disabled'}>Kiểm tra</button>`}</div>${state.checked ? `<div class="answer-links"><a href="${escapeHtml(card.source)}" target="_blank" rel="noopener noreferrer">Nguồn đáp án tham khảo</a><button class="subtle-button" data-action="flip">Lật thẻ để xem chi tiết</button></div>` : ''}`;
  }

  function renderCard() {
    const card = currentCard();
    if (!card) return;
    const test = Boolean(state.test);
    const exam = examsById.get(card.exam);
    const group=uniqueGroup(card);
    $('card-label').innerHTML = `<strong>Câu ${cardNumber(card)}</strong> <span>· ${escapeHtml(exam.label)}${group?` · gốc ${card.number}`:''}</span>`;
    $('card-type').textContent = state.flipped ? 'MẶT ĐÁP ÁN' : test ? 'BÀI KIỂM TRA' : 'MẶT CÂU HỎI';
    $('star-button').setAttribute('aria-pressed', String(state.stars.has(card.id)));
    $('star-button').setAttribute('aria-label', state.stars.has(card.id) ? 'Bỏ đánh dấu câu này' : 'Đánh dấu câu này');
    const text=studyText(card);
    const textView = Boolean(text) && state.view === 'text';
    $('card-front').classList.toggle('text-front',textView);
    $('question-image').innerHTML = textView ? `<div class="question-transcript"><p class="question-stem">${escapeHtml(text.question)}</p><ol class="text-options">${Object.entries(text.options).map(([letter,value])=>`<li><span>${letter}</span><p>${escapeHtml(value)}</p></li>`).join('')}</ol></div>` : questionSvg(card);
    $('view-image-button').hidden = !text || state.flipped;
    $('view-image-button').textContent = textView ? 'Xem ảnh đề' : 'Xem bản chữ';
    renderBack(card);
    $('card-front').hidden = state.flipped;
    $('card-back').hidden = !state.flipped;
    $('flip-button').hidden = test;
    $('flip-button').querySelector('span').textContent = state.flipped ? 'Trở lại câu hỏi' : 'Xem đáp án';
    $('card-hint').textContent = test ? 'Kết quả chỉ hiện sau khi nộp bài.' : state.flipped ? 'Ghi nhận mức độ nhớ để ôn lần sau.' : studyNote(card) ? 'Câu này có ghi chú trong mặt đáp án.' : group ? `Đã gộp ${group.memberIds.length} lượt xuất hiện · Lật thẻ để xem nguồn.` : 'Tự trả lời trước, lật thẻ sau.';
    $('self-grade').hidden = state.mode !== 'cards';
    renderAnswerArea();
    const queue = activeQueue();
    $('position').innerHTML = `${state.index+1} <span>/ ${queue.length}</span>`;
    $('previous').disabled = queue.length < 2;
    $('next').disabled = queue.length < 2;
    $('session-progress').firstElementChild.style.width = `${(state.index+1)/queue.length*100}%`;
    renderMap();
    const next = queue[(state.index+1)%queue.length];
    if (next && next.id !== card.id) { const image = new Image(); image.src = next.image; }
  }

  function render() {
    renderLibrary();
    renderHeader();
    const setup = state.mode === 'test' && !state.test && !state.results;
    const results = Boolean(state.results);
    const empty = !activeQueue().length && !setup && !results;
    const studying = !setup && !results && !empty;
    $('test-setup').hidden = !setup;
    $('test-results').hidden = !results;
    $('test-session-bar').hidden = !state.test;
    $('study-card').hidden = !studying;
    $('study-controls').hidden = !studying;
    $('session-progress').hidden = !studying;
    $('question-map').hidden = !studying;
    $('empty-state').hidden = !empty;
    if (state.test) $('test-session-label').textContent = `Bài kiểm tra · ${Object.values(state.test.answers).filter(answer => answer.length).length}/${state.test.cards.length} câu đã chọn`;
    if (studying) renderCard();
    if (results) renderResults();
  }

  function navigate(delta) {
    const queue = activeQueue();
    if (!queue.length) return;
    state.index = (state.index + delta + queue.length) % queue.length;
    resetCard();
    render();
  }

  function flip() {
    if (state.test || !currentCard() || $('study-card').hidden) return;
    state.flipped = !state.flipped;
    renderCard();
  }

  function mark(status) {
    const card = currentCard();
    if (!card || state.test) return;
    state.progress[card.id] = status;
    save();
    if (state.filter === 'learning' && status === 'known') { rebuildQueue(); render(); }
    else navigate(1);
  }

  function selectChoice(letter) {
    const card = currentCard();
    if (!card || state.checked || (studyText(card) && !Object.keys(studyText(card).options).includes(letter)) || (!state.test && (state.mode !== 'learn' || studyNote(card)))) return;
    state.selected = state.selected.includes(letter) ? state.selected.filter(value => value !== letter) : card.answer.length === 1 ? [letter] : [...state.selected,letter];
    if (state.test) state.test.answers[card.id] = [...state.selected];
    renderAnswerArea();
    renderMap();
    if (state.test) $('test-session-label').textContent = `Bài kiểm tra · ${Object.values(state.test.answers).filter(answer => answer.length).length}/${state.test.cards.length} câu đã chọn`;
    $('answer-area').querySelector(`[data-choice="${letter}"]`)?.focus({preventScroll:true});
  }

  function checkAnswer() {
    const card = currentCard();
    if (!card || !state.selected.length || state.test || state.checked || studyNote(card)) return;
    state.checked = true;
    state.progress[card.id] = sameAnswer(state.selected,card.answer) ? 'known' : 'learning';
    save();
    renderAnswerArea(); renderLibrary(); renderMap();
  }

  function changeExam(id) {
    if (state.test) return;
    state.examId = id; state.reviewIds = null; state.results = null;
    state.query = ''; state.filter = 'all'; $('search').value = '';
    rebuildQueue(); save(); render();
  }

  function changeMode(mode) {
    if (state.test) return;
    state.mode = mode; state.results = null;
    resetCard(); render();
  }

  function startTest() {
    const eligible = state.queue.filter(card => !studyNote(card));
    if (!eligible.length) { toast('Không có câu đủ điều kiện trong bộ lọc này. Hãy chọn Tất cả thẻ.'); return; }
    const count = Math.min(Number($('test-count').value), eligible.length);
    state.test = {cards:shuffled(eligible).slice(0,count), answers:{}, startedAt:Date.now()};
    state.results = null; state.index = 0; resetCard(); render();
  }

  function submitTest(force = false) {
    if (!state.test) return;
    const unanswered = state.test.cards.filter(card => !state.test.answers[card.id]?.length).length;
    if (unanswered && !force) { confirmAction(`Còn ${unanswered} câu chưa chọn đáp án. Bạn muốn nộp bài luôn không?`,()=>submitTest(true)); return; }
    const test = state.test;
    const rows = test.cards.map(card => ({card, selected:test.answers[card.id] || [], correct:sameAnswer(test.answers[card.id] || [],card.answer)}));
    rows.forEach(row => { state.progress[row.card.id] = row.correct ? 'known' : 'learning'; });
    const correct = rows.filter(row => row.correct).length;
    state.results = {rows, correct, total:rows.length};
    state.attempts.push({date:new Date().toISOString(), examId:state.examId, correct, total:rows.length});
    state.test = null; state.index = 0; resetCard(); save(); render();
  }

  function renderResults() {
    const {rows,correct,total} = state.results;
    const wrong = total-correct;
    $('test-results').innerHTML = `<div class="score-circle">${Math.round(correct/total*100)}%<small>KẾT QUẢ CỦA BẠN</small></div><h2>${correct === total ? 'Bạn đã nắm rất chắc bộ câu này.' : 'Thêm một lần luyện, thêm một lần nhớ.'}</h2><p>Đúng <strong>${correct}/${total}</strong> câu${wrong ? ` · ${wrong} câu cần ôn thêm` : ' · Hoàn thành trọn vẹn'}.</p><div class="result-actions">${wrong ? '<button class="primary-button" id="review-wrong">Ôn lại các câu sai</button>' : ''}<button class="secondary-button" id="new-test">Làm bài mới</button><button class="secondary-button" id="back-to-cards">Về thẻ ghi nhớ</button></div><p>Chọn một câu để xem lại đáp án. Xanh là đúng, hồng là cần ôn thêm.</p><div class="result-grid">${rows.map((row,index) => `<button class="${row.correct ? 'correct' : 'incorrect'}" data-result-index="${index}" title="${escapeHtml(examsById.get(row.card.exam).label)} · Câu ${row.card.number}" aria-label="Xem câu ${row.card.number}, ${row.correct ? 'đúng' : 'chưa đúng'}">${index+1}</button>`).join('')}</div>`;
  }

  function reviewResults(onlyWrong, index) {
    const rows = onlyWrong ? state.results.rows.filter(row => !row.correct) : state.results.rows;
    const selectedRow = index === undefined ? null : rows[index];
    state.reviewIds = rows.map(row => row.card.id);
    state.results = null; state.mode = 'learn'; state.filter = 'all'; state.query = ''; $('search').value = '';
    rebuildQueue();
    if (selectedRow) {
      state.index = Math.max(0,state.queue.findIndex(card => card.id === selectedRow.card.id));
      state.selected = [...selectedRow.selected]; state.checked = true;
    }
    render();
  }

  function clearFilters() {
    state.query = ''; state.filter = 'all'; $('search').value = '';
    rebuildQueue(); render();
  }

  $('exam-list').addEventListener('click', event => { const button = event.target.closest('[data-exam]'); if (button) changeExam(button.dataset.exam); });
  $('all-exams').addEventListener('click', () => changeExam('all'));
  $('unique-deck').addEventListener('click',()=>changeExam('unique'));
  document.querySelectorAll('[data-mode]').forEach(button => button.addEventListener('click',() => changeMode(button.dataset.mode)));
  document.querySelector('.mode-tabs').addEventListener('keydown', event => {
    if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key) || state.test) return;
    const modes = ['cards','learn','test'];
    const index = event.key === 'Home' ? 0 : event.key === 'End' ? 2 : (modes.indexOf(state.mode)+(event.key === 'ArrowRight' ? 1 : 2))%3;
    event.preventDefault(); event.stopPropagation(); changeMode(modes[index]);
    document.querySelector(`[data-mode="${modes[index]}"]`).focus();
  });
  let searchTimer;
  $('search').addEventListener('input',event => {
    clearTimeout(searchTimer);
    const value = event.target.value;
    searchTimer = setTimeout(() => { state.query = value; rebuildQueue(); render(); },150);
  });
  $('status-filter').addEventListener('change',event => { state.filter = event.target.value; rebuildQueue(); render(); });
  $('shuffle-button').addEventListener('click',() => { state.queue = shuffled(state.queue); state.index = 0; resetCard(); render(); toast('Đã trộn thứ tự thẻ.'); });
  $('notes-button').addEventListener('click',() => { state.examId = state.examId==='unique'?'unique':'all'; state.reviewIds = null; state.filter = 'notes'; state.query = ''; $('search').value = ''; state.mode = 'cards'; state.results = null; rebuildQueue(); render(); });
  $('card-back').addEventListener('click',event=>{
    const button=event.target.closest('[data-open-origin]');if(!button||state.test)return;
    const card=cardsById.get(button.dataset.openOrigin);changeExam(card.exam);
    state.mode='cards';state.index=state.queue.findIndex(item=>item.id===card.id);resetCard();render();
  });
  $('clear-filters').addEventListener('click',clearFilters);
  $('flip-button').addEventListener('click',flip);
  $('previous').addEventListener('click',() => navigate(-1));
  $('next').addEventListener('click',() => navigate(1));
  $('mark-learning').addEventListener('click',() => mark('learning'));
  $('mark-known').addEventListener('click',() => mark('known'));
  $('star-button').addEventListener('click',() => {
    const card = currentCard(); if (!card) return;
    state.stars.has(card.id) ? state.stars.delete(card.id) : state.stars.add(card.id);
    save();
    if (state.filter === 'starred' && !state.stars.has(card.id)) { rebuildQueue(); render(); } else renderCard();
  });
  $('answer-area').addEventListener('click',event => {
    const choice = event.target.closest('[data-choice]');
    if (choice) { selectChoice(choice.dataset.choice); return; }
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (action === 'check') checkAnswer();
    if (['flip','reveal-note'].includes(action)) flip();
    if (action === 'next') navigate(1);
    if (action === 'test-next') state.index === state.test.cards.length-1 ? submitTest() : navigate(1);
  });
  $('question-grid').addEventListener('click',event => {
    const button = event.target.closest('[data-index]'); if (!button) return;
    state.index = Number(button.dataset.index); resetCard(); render();
  });
  $('start-test').addEventListener('click',startTest);
  $('submit-test').addEventListener('click',()=>submitTest());
  $('exit-test').addEventListener('click',() => { state.test = null; state.index = 0; resetCard(); render(); });
  $('test-results').addEventListener('click',event => {
    const button = event.target.closest('button'); if (!button) return;
    if (button.id === 'review-wrong') reviewResults(true);
    if (button.id === 'new-test') { state.results = null; state.index = 0; render(); }
    if (button.id === 'back-to-cards') changeMode('cards');
    if (button.dataset.resultIndex !== undefined) reviewResults(false,Number(button.dataset.resultIndex));
  });
  $('review-banner').addEventListener('click',event => { if (event.target.closest('#leave-review')) { state.reviewIds = null; rebuildQueue(); render(); } });
  function openZoom() {
    const card = currentCard(); if (!card || $('study-card').hidden) return;
    $('dialog-title').textContent = `${examsById.get(card.exam).label} · Câu ${card.number}`;
    $('dialog-image').innerHTML = questionSvg(card);
    $('image-dialog').showModal();
  }
  $('zoom-button').addEventListener('click',openZoom);
  $('question-image').addEventListener('click',event => {if(event.target.closest('svg')) openZoom();});
  $('view-image-button').addEventListener('click',() => {state.view=state.view==='text'?'image':'text';renderCard();});
  $('close-dialog').addEventListener('click',() => $('image-dialog').close());
  $('image-dialog').addEventListener('click',event => { if (event.target === $('image-dialog')) $('image-dialog').close(); });
  $('theme-button').addEventListener('click',() => { state.theme = state.theme === 'dark' ? 'light' : 'dark'; document.body.classList.toggle('dark',state.theme === 'dark'); save(); });
  $('reset-progress').addEventListener('click',() => {
    confirmAction('Đặt lại toàn bộ tiến độ và lịch sử kiểm tra trên trình duyệt này? Các câu đã đánh dấu vẫn được giữ.',()=>{
      state.progress = {}; state.attempts = []; state.results = null; state.test = null;
      rebuildQueue(); save(); render(); toast('Đã đặt lại tiến độ học.');
    });
  });
  $('confirm-cancel').addEventListener('click',()=>{$('confirm-dialog').close();pendingConfirmation=null;});
  $('confirm-accept').addEventListener('click',()=>{const action=pendingConfirmation;pendingConfirmation=null;$('confirm-dialog').close();action?.();});
  $('confirm-dialog').addEventListener('cancel',()=>{pendingConfirmation=null;});
  document.addEventListener('keydown',event => {
    const editing = event.target.closest('input,select,textarea,[contenteditable=true]');
    if ($('image-dialog').open || $('confirm-dialog').open || event.ctrlKey || event.metaKey || event.altKey || editing) return;
    if (event.key === '/') { event.preventDefault(); if (!$('search').disabled) $('search').focus(); return; }
    if ($('study-card').hidden) return;
    if (event.code === 'Space' && !event.target.closest('button,a,summary')) { event.preventDefault(); flip(); }
    if (event.key === 'ArrowLeft') { event.preventDefault(); navigate(-1); }
    if (event.key === 'ArrowRight') { event.preventDefault(); navigate(1); }
    if (/^[1-4]$/.test(event.key)) { event.preventDefault(); selectChoice('ABCD'[Number(event.key)-1]); }
    if (event.key === 'Enter' && state.mode === 'learn' && !event.target.closest('button,a,summary')) { event.preventDefault(); state.checked ? navigate(1) : checkAnswer(); }
  });
  rebuildQueue();
  render();
})();
