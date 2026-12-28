/* ==========================================================
   store.js - 데이터 보관과 자동 저장(임시 저장)
   서버가 없으니까 브라우저 안의 저장 공간(localStorage)에 넣어요.
   ========================================================== */

const STORE_KEY = 'castfile-v1';
const OLD_STORE_KEY = 'charchart-v1'; // 예전 이름으로 저장된 내용이 있으면 이어서 써요

/* 전체 데이터의 모양
   state = {
     published : 마지막으로 페이지에 올린 내용의 지문(hash)과 방법 (js/publish.js)
     githubId  : '내 페이지' 창에 적은 깃허브 아이디
     currentId : 지금 편집 중인 캐릭터의 id
     folders   : [{ id, name }]
     characters: [{ id, no, folderId, isPublic, chart: {...}, sns: {...}, draft: {...} }]
   }
   chart와 sns의 자세한 모양은 safe.js의 cleanChart, cleanSns에 있어요. */
let state = null;

// 쓰다 만 SNS 글. 추가 버튼을 누르기 전에도 저장돼서 탭을 바꿔도 안 사라져요.
function emptyDraft() {
  const now = new Date();
  // padStart(2, '0'): 9 → '09'처럼 두 자리로 맞추기
  const time = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
  return { time, text: '', image: '', editingId: '' };
}

function makeCharacter(chart, sns, folderId = '') {
  // 지금 있는 번호 중 제일 큰 것 + 1
  const no = Math.max(0, ...(state ? state.characters.map((c) => c.no) : [])) + 1;
  return {
    id: newId(), no, folderId,
    isPublic: false, // 내 페이지에 공개할지. 실수로 공개되지 않게 처음엔 꺼둬요.
    chart: chart || cleanChart({ title: 'Agent Profile', rows: [{ label: '이름' }, { label: '나이' }, { label: '직업' }] }),
    sns: sns || cleanSns({}),
    draft: emptyDraft(),
  };
}

// 지금 편집 중인 캐릭터
function current() {
  return state.characters.find((c) => c.id === state.currentId) || state.characters[0];
}

// 캐릭터 이름 = 첫 번째 항목의 내용
function nameOf(character) {
  const first = character.chart.rows[0];
  return (first && first.value.trim()) || '이름 없는 캐릭터';
}

// 저장돼 있던 데이터도 믿지 않고 한 번 검사해서 써요
function cleanState(raw) {
  const folders = cleanList(raw.folders, 100).map((f) => ({ id: cleanText(f.id, 40), name: cleanText(f.name, 30, '폴더') }));
  const characters = cleanList(raw.characters, 1000).map((c, index) => {
    const sns = cleanSns(c.sns);
    // cleanSns는 글마다 새 id를 붙여요. 수정 중이던 글을 찾을 수 있게 원래 id를 돌려놔요.
    cleanList(c.sns && c.sns.posts, 500).forEach((post, i) => { sns.posts[i].id = cleanText(post.id, 40) || newId(); });
    const draft = c.draft && typeof c.draft === 'object' ? c.draft : {};
    return {
      id: cleanText(c.id, 40) || newId(),
      no: Number.isInteger(c.no) ? c.no : index + 1,
      isPublic: c.isPublic === true,
      folderId: folders.some((f) => f.id === c.folderId) ? c.folderId : '',
      chart: cleanChart(c.chart),
      sns,
      draft: {
        time: cleanTime(draft.time), text: cleanText(draft.text, 2000), image: cleanImage(draft.image),
        editingId: sns.posts.some((p) => p.id === draft.editingId) ? draft.editingId : '',
      },
    };
  });
  const published = raw.published && typeof raw.published === 'object' ? raw.published : {};
  return { published: { hash: cleanText(published.hash, 40), auto: published.auto === true }, githubId: cleanText(raw.githubId, 39), currentId: cleanText(raw.currentId, 40), folders, characters };
}

// 페이지를 열 때 저장된 내용을 꺼내요
function loadState() {
  let text = null;
  try {
    text = localStorage.getItem(STORE_KEY) || localStorage.getItem(OLD_STORE_KEY);
    if (text) state = cleanState(JSON.parse(text));
  } catch (error) {
    // 내용이 깨져서 못 읽으면, 덮어쓰기 전에 원본을 따로 남겨둬요
    try { if (text) localStorage.setItem(STORE_KEY + '-broken', text); } catch (e) { /* 저장 공간이 막힌 경우 */ }
  }
  if (!state) state = { published: { hash: '', auto: false }, githubId: '', currentId: '', folders: [], characters: [] };
  if (state.characters.length === 0) state.characters.push(makeCharacter()); // 최소 한 명은 있게
  state.currentId = current().id;
}

/* ---------- 자동 저장 ----------
   글자를 칠 때마다 저장하면 너무 잦으니까, 입력이 0.4초 멈추면 한 번 저장해요.
   이런 방식을 "디바운스(debounce)"라고 불러요. */
let saveTimer = 0;
let dirty = false; // 아직 저장 안 된 변경이 있는지

function scheduleSave() {
  dirty = true;
  $('#save-status').textContent = '저장 중…';
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 400);
}

function saveNow() {
  clearTimeout(saveTimer);
  if (!dirty) return;
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
    dirty = false;
    $('#save-status').textContent = '자동 저장됨';
    renderSync();
  } catch (error) {
    // 저장 공간이 꽉 찼거나(보통 약 5MB) 브라우저가 저장을 막은 경우
    $('#save-status').textContent = '자동 저장 안 됨';
    toast('브라우저에 저장하지 못했어요. 작업 파일로 저장해두세요.');
  }
}

// 다른 앱으로 넘어가거나 창을 닫을 때, 기다리지 않고 바로 저장해요
document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });
window.addEventListener('pagehide', saveNow);
