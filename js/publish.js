/* ==========================================================
   publish.js - 내 캐릭터를 내 페이지에 올리기

   방법 1 (기본) : castfile.json을 받고 깃허브 업로드 화면을 열어요. 올리는 건 직접.
   방법 2 (선택) : 깃허브 토큰이 있으면 버튼만 눌러 바로 올려요.
   ========================================================== */

/* ---------- 토큰 보관 ----------
   [보안] 토큰은 비밀번호 같은 거라서 이렇게 다뤄요.
   - state에 넣지 않아요. 그래서 백업 파일이나 페이지 파일에 절대 섞이지 않아요.
   - '기억하기'를 켜면 localStorage(계속 남음), 끄면 sessionStorage(탭을 닫으면 사라짐)에 넣어요.
   - api.github.com 한 곳에만 보내요. */
const TOKEN_KEY = 'castfile-token';

function getToken() {
  try {
    return sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY) || '';
  } catch (error) { return ''; }
}

function removeToken() {
  try {
    sessionStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(TOKEN_KEY);
  } catch (error) { /* 저장 공간이 막힌 경우 */ }
}

function saveToken() {
  const token = $('#token').value.trim();
  // github_pat_로 시작하는 토큰만 받아요. 예전 방식(ghp_)은 모든 저장소를 고칠 수 있어서 위험해요.
  if (!/^github_pat_[A-Za-z0-9_]{20,300}$/.test(token)) {
    toast('github_pat_로 시작하는 토큰을 넣어주세요.');
    return;
  }
  removeToken(); // 예전 토큰이 남지 않게 먼저 지워요
  try {
    ($('#token-remember').checked ? localStorage : sessionStorage).setItem(TOKEN_KEY, token);
  } catch (error) {
    toast('이 브라우저가 저장을 막고 있어서 토큰을 쓸 수 없어요.');
    return;
  }
  $('#token').value = ''; // 화면에 남겨두지 않아요
  renderToken();
  toast('이제 내 페이지 업데이트를 누르면 바로 올라가요.');
}

function renderToken() {
  const on = Boolean(getToken());
  $('#token-status').textContent = on ? '자동 올리기가 켜져 있어요.' : '';
  $('#token-remove').hidden = !on;
  renderSync(); // 토큰이 있어야 쓸 수 있는 이어하기 버튼도 같이 바꿔요
}

/* ---------- 올릴 내용 만들기 ---------- */

// 깃허브 아이디. '@'를 붙여 써도 되고, 모양이 틀리면 빈 글자를 돌려줘요.
function myGithubId() {
  const id = state.githubId.trim().replace(/^@/, '');
  return isGithubId(id) ? id : '';
}

// 공개로 고른 캐릭터만 담은 페이지 파일의 내용
function pageFileText() {
  const characters = state.characters.filter((c) => c.isPublic);
  // 공개하는 캐릭터가 들어 있는 폴더만 넣어요. 비공개 폴더 이름이 새어나가지 않게요.
  const folders = state.folders.filter((f) => characters.some((c) => c.folderId === f.id));
  return JSON.stringify({
    app: 'castfile', version: 1, type: 'page', folders,
    // 쓰다 만 글(draft)은 빼고 필요한 것만 골라 담아요
    characters: characters.map((c) => ({ no: c.no, folderId: c.folderId, chart: c.chart, sns: c.sns })),
  });
}

/* 긴 글을 짧은 "지문"으로 바꿔요. 내용이 한 글자만 달라도 지문이 달라져요.
   그래서 전체 내용을 따로 저장하지 않아도 바뀌었는지 알 수 있어요. */
function hashText(text) {
  let a = 5381;
  let b = 52711;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    a = Math.imul(a, 33) ^ code;
    b = Math.imul(b, 31) ^ code;
  }
  return (a >>> 0).toString(36) + '-' + (b >>> 0).toString(36) + '-' + text.length;
}

function rememberPublished(text, auto) {
  state.published = { hash: hashText(text), auto };
  renderPageStatus();
  scheduleSave();
}

// 모아보기 맨 아래에 페이지 상태를 알려줘요
function renderPageStatus() {
  const { hash, auto } = state.published;
  let message = '';
  let changed = false;
  if (hash) {
    changed = hash !== hashText(pageFileText());
    if (changed) message = '내 페이지에 반영 안 된 수정이 있어요';
    // 직접 올리는 방식은 정말 올렸는지 알 수 없어서, 파일을 받은 것까지만 말해요
    else message = auto ? '내 페이지가 최신이에요' : '마지막으로 받은 페이지 파일과 같아요';
  }
  $('#page-status').textContent = message;
  $('#page-update').hidden = !changed;
}

/* ---------- 올리기 ---------- */

// 파일 내용을 깃허브가 원하는 base64 글자로 바꿔요 (한글이 있어도 안 깨지는 방법)
function toBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]); // 'data:...;base64,내용'에서 내용만
    reader.onerror = () => reject(new Error('파일을 만들지 못했어요.'));
    reader.readAsDataURL(blob);
  });
}

// 깃허브 API에 요청 보내기. accept = 받고 싶은 응답 형식
async function callGithub(path, { accept = 'application/vnd.github+json', ...options } = {}) {
  let response;
  try {
    response = await fetch('https://api.github.com' + path, {
      ...options,
      cache: 'no-store',
      credentials: 'omit',
      headers: { Accept: accept, Authorization: 'Bearer ' + getToken() },
    });
  } catch (error) {
    throw new Error('깃허브에 연결하지 못했어요. 인터넷을 확인해주세요.');
  }
  if (response.status === 401) throw new Error('토큰이 만료됐거나 틀려요. 페이지 설정에서 새로 넣어주세요.');
  return response;
}

// 저장소에 있는 파일의 번호표(sha)를 가져와요. 내용이 바뀌면 번호표도 바뀌어요. 없으면 빈 글자.
async function getFileSha(id, repo, fileName) {
  const response = await callGithub(`/repos/${id}/${repo}/contents/`);
  if (response.status === 404) return ''; // 저장소가 비어 있을 때도 404가 나와요
  if (!response.ok) throw new Error('깃허브가 요청을 거절했어요. 토큰 권한을 확인해주세요.');
  const files = await response.json();
  const file = Array.isArray(files) ? files.find((f) => f.name === fileName) : null;
  return file ? file.sha : '';
}

/** 파일을 올리고 새 번호표(sha)를 돌려줘요. 이미 있는 파일을 바꿀 때는 지금 번호표(sha)를 같이 보내야 해요. */
async function putFile(id, repo, fileName, text, sha, message) {
  // 커밋에 진짜 이메일이 남지 않게 깃허브의 가짜 주소를 적어요
  const person = { name: id, email: `${id}@users.noreply.github.com` };
  const content = await toBase64(new Blob([text]));
  const response = await callGithub(`/repos/${id}/${repo}/contents/${fileName}`, {
    method: 'PUT',
    // sha가 빈 글자면 undefined로 바꿔서 아예 안 보내요 (= 새 파일 만들기)
    body: JSON.stringify({ message, content, sha: sha || undefined, author: person, committer: person }),
  });
  if (response.ok) return (await response.json()).content.sha;
  if (response.status === 403 || response.status === 404) {
    throw new Error(`${repo} 저장소에 올릴 수 없어요. 저장소가 있는지, 토큰에서 그 저장소와 Contents 쓰기 권한을 골랐는지 확인해주세요.`);
  }
  if (response.status === 409 || response.status === 422) throw new Error('다른 곳에서 먼저 바뀌었어요. 한 번 더 눌러주세요.');
  throw new Error('깃허브에 올리지 못했어요. 잠시 뒤에 다시 해주세요.');
}

/** '내 페이지 업데이트' 버튼 */
async function updatePage() {
  const id = myGithubId();
  const shown = state.characters.filter((c) => c.isPublic);
  const hiddenOnes = state.characters.filter((c) => !c.isPublic);
  if (!id || shown.length === 0) {
    if (!$('#page-dialog').open) openPageDialog();
    toast(shown.length === 0 ? '공개할 캐릭터를 한 명 이상 골라주세요.' : '깃허브 아이디를 적어주세요.');
    return;
  }

  // 누구나 볼 수 있게 되는 일이라, 올리기 전에 누가 공개되는지 보여줘요
  const names = (list) => list.map(nameOf).join(', ');
  const question = `내 페이지를 이렇게 바꿀까요?\n\n공개 ${shown.length}명: ${names(shown)}`
    + (hiddenOnes.length ? `\n\n공개 안 함 ${hiddenOnes.length}명: ${names(hiddenOnes)}` : '');
  if (!(await ask(question))) return;

  const text = pageFileText();
  const blob = new Blob([text], { type: 'application/json' });
  // 깃허브 웹사이트에서는 파일 하나를 25MB까지만 올릴 수 있어요
  if (blob.size > 25 * 1024 * 1024) { toast('파일이 25MB를 넘어서 올릴 수 없어요. 캐릭터나 사진을 줄여주세요.'); return; }

  if (getToken()) {
    toast('올리는 중…');
    const sha = await getFileSha(id, PAGE_REPO, PAGE_FILE);
    await putFile(id, PAGE_REPO, PAGE_FILE, text, sha, 'castfile 페이지 업데이트');
    pageCache.delete(id); // 기억해둔 옛날 페이지를 버려요
    rememberPublished(text, true);
    toast('내 페이지에 올렸어요. 5분쯤 안에 바뀐 내용이 보여요.');
  } else {
    download(blob, PAGE_FILE);
    rememberPublished(text, false);
    window.open(`https://github.com/${id}/${PAGE_REPO}/upload/main`, '_blank', 'noopener');
    toast('받은 castfile.json을 깃허브 화면에 끌어다 놓고 Commit changes를 눌러주세요.');
  }
}

/** '내 페이지' 버튼: 내 페이지를 새 탭에서 열어요. 만들던 화면은 그대로 남아 있어요. */
function goMyPage() {
  if (!myPageLink()) {
    openPageDialog();
    toast('깃허브 아이디를 먼저 적어주세요.');
    return;
  }
  window.open(myPageLink(), '_blank', 'noopener');
}

/* ---------- '페이지 설정' 창 ---------- */

// 내 페이지 주소. location.href에서 # 앞부분만 떼어 써요.
function myPageLink() {
  const id = myGithubId();
  return id ? `${location.href.split('#')[0]}#@${id}` : '';
}

function renderPageLink() {
  $('#page-link').textContent = myPageLink();
  $('#page-copy').disabled = !myPageLink();
}

function openPageDialog() {
  $('#page-picks').replaceChildren(...state.characters.map((c) => {
    const box = el('input', { type: 'checkbox' });
    box.checked = c.isPublic;
    box.addEventListener('change', () => { c.isPublic = box.checked; renderFolder(); scheduleSave(); });
    return el('label', {}, box, nameOf(c));
  }));
  $('#github-id').value = state.githubId;
  $('#token').value = '';
  renderPageLink();
  renderToken();
  $('#page-dialog').showModal();
}

async function copyPageLink() {
  try {
    await navigator.clipboard.writeText(myPageLink());
    toast('링크를 복사했어요.');
  } catch (error) {
    toast('복사하지 못했어요. 링크를 직접 복사해주세요.');
  }
}

function setupPublish() {
  // 올리는 동안 두 번 눌리지 않게 onSave가 버튼을 잠가줘요
  onSave('#page-update', updatePage, '');
  onSave('#page-update-2', updatePage, '');
  $('#page-go').addEventListener('click', goMyPage);
  $('#page-open').addEventListener('click', openPageDialog);
  $('#page-close').addEventListener('click', () => $('#page-dialog').close());
  $('#page-copy').addEventListener('click', copyPageLink);
  $('#token-save').addEventListener('click', saveToken);
  $('#token-remove').addEventListener('click', () => { removeToken(); renderToken(); toast('이 브라우저에서 토큰을 지웠어요.'); });
  $('#github-id').addEventListener('input', (event) => {
    state.githubId = event.target.value;
    renderPageLink();
    scheduleSave();
  });
}
