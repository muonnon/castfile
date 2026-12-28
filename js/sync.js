/* ==========================================================
   sync.js - PC·폰 이어하기
   전체 내용(공개 안 한 캐릭터, 쓰다 만 글 포함)을 내 비공개 저장소에 저장하고,
   다른 기기에서 가져와요. 토큰과 깃허브 요청은 publish.js의 함수를 같이 써요.
   ========================================================== */

const SAVE_REPO = 'castfile-save';
const SAVE_FILE = 'save.json';
const SYNC_KEY = 'castfile-sync';

/* 이 기기가 마지막으로 저장하거나 가져온 때의 기록이에요. 기기마다 달라서 state에 넣지 않아요.
   sha  = 그때 깃허브 파일의 번호표 → 지금 번호표와 다르면 "다른 기기에서 저장했다"는 뜻
   hash = 그때 내용의 지문          → 지금 지문과 다르면 "이 기기에서 고쳤다"는 뜻 */
function getSyncMark() {
  try {
    const mark = JSON.parse(localStorage.getItem(SYNC_KEY));
    if (mark && typeof mark.sha === 'string' && typeof mark.hash === 'string') return mark;
  } catch (error) { /* 기록이 없거나 깨진 경우 */ }
  return { sha: '', hash: '' };
}

// text = 저장하거나 가져온 바로 그 내용. 저장하는 사이에 더 쓴 글은 '저장 안 됨'으로 남아요.
function setSyncMark(sha, text) {
  try {
    localStorage.setItem(SYNC_KEY, JSON.stringify({ sha, hash: hashText(text) }));
  } catch (error) { /* 저장 공간이 막힌 경우: 다음에 한 번 더 물어보게 될 뿐이에요 */ }
  renderSync();
}

// 저장할 내용. 지금 고른 캐릭터(currentId)는 기기마다 달라도 되니까 빼요.
function syncText() {
  const data = cleanState(state);
  delete data.currentId;
  return JSON.stringify({ app: 'castfile', version: 1, type: 'save', ...data });
}

function hasLocalChange() {
  return getSyncMark().hash !== hashText(syncText());
}

// 처음 열어서 아무것도 안 쓴 상태인지
function isBlank() {
  const c = state.characters[0];
  return state.characters.length === 1 && state.folders.length === 0
    && !c.chart.photo && !c.chart.intro && !c.chart.note && !c.chart.prompt && !c.chart.snsId
    && c.chart.rows.every((row) => !row.value)
    && !c.sns.name && !c.sns.bio && !c.sns.avatar && c.sns.posts.length === 0
    && !c.draft.text && !c.draft.image;
}

function canSync() {
  return Boolean(getToken() && myGithubId());
}

function renderSync() {
  const { sha } = getSyncMark();
  const isPage = location.hash.startsWith('#@');
  $('#sync-quick').hidden = isPage || !sha || !canSync();
  if (!$('#sync-dialog').open) return; // 창이 닫혀 있으면 아래는 계산할 필요가 없어요
  $('#sync-up').disabled = !canSync();
  $('#sync-down').disabled = !canSync();
  let message = '먼저 2번에서 아이디와 토큰을 넣어주세요.';
  if (canSync()) {
    if (!sha) message = '아직 이 기기에서 저장하거나 가져온 적이 없어요.';
    else message = hasLocalChange() ? '깃허브에 저장 안 된 수정이 있어요.' : '마지막으로 저장한 내용과 같아요.';
  }
  $('#sync-status').textContent = message;
}

/* [보안] 공개 저장소에 저장하면 숨겨둔 캐릭터까지 모두에게 보여요.
   그래서 저장하기 전에 매번 비공개인지 확인하고, 공개면 멈춰요. */
async function checkSaveRepo(id) {
  const response = await callGithub(`/repos/${id}/${SAVE_REPO}`);
  if (response.status === 404) throw new Error('castfile-save 저장소를 찾을 수 없어요. 저장소를 만들었는지, 토큰에서 그 저장소를 선택했는지 확인해주세요.');
  if (!response.ok) throw new Error('깃허브가 요청을 거절했어요. 토큰 권한을 확인해주세요.');
  if ((await response.json()).private !== true) throw new Error('castfile-save 저장소가 공개 상태라서 멈췄어요. 깃허브에서 Private으로 바꿔주세요.');
}

/** 이 기기 → 깃허브 */
async function syncUp() {
  const id = myGithubId();
  toast('깃허브에 저장하는 중…');
  await checkSaveRepo(id);
  const remoteSha = await getFileSha(id, SAVE_REPO, SAVE_FILE);
  // 내가 마지막으로 본 뒤에 다른 기기에서 저장했다면, 덮어쓰기 전에 물어봐요
  if (remoteSha && remoteSha !== getSyncMark().sha
    && !(await ask('다른 기기에서 저장한 내용이 깃허브에 있어요.\n이 기기의 내용으로 덮어쓸까요?\n\n그 내용이 필요하면 취소하고 먼저 가져와주세요.'))) return;
  const text = syncText();
  const newSha = await putFile(id, SAVE_REPO, SAVE_FILE, text, remoteSha, 'castfile 저장');
  setSyncMark(newSha, text);
  toast('깃허브에 저장했어요. 다른 기기에서 가져오면 돼요.');
}

/** 깃허브 → 이 기기 */
async function syncDown() {
  const id = myGithubId();
  const sha = await getFileSha(id, SAVE_REPO, SAVE_FILE);
  if (!sha) throw new Error('깃허브에 저장된 내용이 없어요. 다른 기기에서 먼저 저장해주세요.');

  // 이 기기에만 있는 수정이 사라질 수 있으면 물어보고, 백업 파일도 받아둬요
  if (!isBlank() && hasLocalChange()) {
    if (!(await ask('이 기기에 깃허브에 저장 안 된 내용이 있어요.\n가져오면 이 기기의 내용이 바뀌어요.\n\n지금 내용은 백업 파일로 받아둘게요. 계속할까요?'))) return;
    saveBackup();
  }

  toast('가져오는 중…');
  // raw 형식으로 달라고 하면 큰 파일도 내용 그대로 받을 수 있어요
  const response = await callGithub(`/repos/${id}/${SAVE_REPO}/contents/${SAVE_FILE}`, { accept: 'application/vnd.github.raw+json' });
  if (!response.ok) throw new Error('깃허브에서 가져오지 못했어요. 잠시 뒤에 다시 해주세요.');
  let data = null;
  try { data = JSON.parse(await response.text()); } catch (error) { /* 아래에서 처리 */ }
  if (!data || data.app !== 'castfile' || data.type !== 'save') throw new Error('깃허브에 있는 저장 파일을 읽을 수 없어요.');

  const next = cleanState(data); // 가져온 내용도 똑같이 검사해요
  if (next.characters.length === 0) throw new Error('저장된 캐릭터가 없어서 멈췄어요.');
  next.currentId = state.currentId; // 보고 있던 캐릭터가 있으면 그대로
  state = next;
  state.currentId = current().id;
  renderAll();
  scheduleSave();
  saveNow();
  setSyncMark(sha, syncText());
  toast('가져왔어요. 이어서 만들면 돼요.');
}

/* 사이트를 열거나 다시 돌아왔을 때, 다른 기기에서 저장한 새 내용이 있으면 알려줘요.
   뒤에서 조용히 확인하는 거라 실패해도 오류를 띄우지 않아요. */
let lastCheck = 0;
let skippedSha = ''; // '취소'를 누른 내용은 이번에는 다시 묻지 않아요

async function checkRemote() {
  if (!canSync() || !getSyncMark().sha || document.hidden || location.hash.startsWith('#@')) return;
  if (Date.now() - lastCheck < 60000) return; // 1분에 한 번만
  lastCheck = Date.now();
  try {
    const sha = await getFileSha(myGithubId(), SAVE_REPO, SAVE_FILE);
    if (!sha || sha === getSyncMark().sha || sha === skippedSha || document.querySelector('dialog[open]')) return;
    if (await ask('다른 기기에서 저장한 새 내용이 있어요. 가져올까요?')) await syncDown();
    else skippedSha = sha;
  } catch (error) { /* 다음에 다시 확인해요 */ }
}

function openSyncDialog() {
  $('#sync-dialog').showModal();
  renderSync();
}

function setupSync() {
  $('#sync-open').addEventListener('click', openSyncDialog);
  $('#sync-close').addEventListener('click', () => $('#sync-dialog').close());
  // 토큰 칸은 페이지 설정 창에 있어서, 그 창을 열고 토큰 부분을 펼쳐줘요
  $('#sync-token').addEventListener('click', () => {
    $('#sync-dialog').close();
    openPageDialog();
    $('#auto-box').open = true;
    (myGithubId() ? $('#token') : $('#github-id')).focus();
  });
  onSave('#sync-quick', syncUp, '');
  onSave('#sync-up', syncUp, '');
  onSave('#sync-down', syncDown, '');
  document.addEventListener('visibilitychange', checkRemote);
}
