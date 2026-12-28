/* ==========================================================
   page.js - 캐릭터 페이지 (다른 사람이 읽는 화면)

   [구조] 이 사이트는 캐릭터를 하나도 보관하지 않아요.
   주소가 #@acast 이면 → acast의 깃허브에 있는 castfile.json을 읽어서 → 화면에 그려요.
   그래서 사이트 주인이 관리할 데이터가 없고, 각자 자기 파일만 관리하면 돼요.

   주소 모양
     #@acast         캐릭터 목록
     #@acast/3       3번 캐릭터의 차트
     #@acast/3/sns   3번 캐릭터의 SNS
   ========================================================== */

const PAGE_REPO = 'castfile-page';  // 각자 만들어야 하는 저장소 이름
const PAGE_FILE = 'castfile.json';  // 그 안에 올려야 하는 파일 이름
const pageCache = new Map();        // 한 번 읽은 페이지는 기억해둬요 (아이디 → 내용)

/** 깃허브에서 페이지 파일을 읽어와요 */
async function fetchPage(id) {
  if (pageCache.has(id)) return pageCache.get(id);

  // HEAD = 그 저장소의 기본 브랜치에 있는 최신 내용
  const url = `https://raw.githubusercontent.com/${id}/${PAGE_REPO}/HEAD/${PAGE_FILE}`;
  let response;
  try {
    // credentials: 'omit' → 쿠키 같은 개인 정보는 보내지 않아요
    // AbortSignal.timeout → 30초 넘게 걸리면 포기해요
    response = await fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(30000) });
  } catch (error) {
    throw new Error('깃허브에 연결하지 못했어요. 잠시 뒤에 다시 열어주세요.');
  }
  if (response.status === 404) throw new Error(`@${id}의 페이지가 없어요. 아이디가 맞는지 확인해주세요.`);
  if (!response.ok) throw new Error('깃허브가 지금 파일을 주지 않아요. 잠시 뒤에 다시 열어주세요.');

  let data;
  try {
    data = JSON.parse(await response.text());
  } catch (error) {
    throw new Error('페이지 파일이 망가져서 읽을 수 없어요.');
  }
  if (!data || data.app !== 'castfile' || data.type !== 'page') throw new Error('castfile에서 만든 페이지 파일이 아니에요.');

  // [보안] 남이 올린 파일이니까 꼭 검사를 거친 내용만 써요
  const page = cleanPage(data);
  pageCache.set(id, page);
  return page;
}

// 화면 위쪽의 제목과 링크
function pageHead(title, href, linkText) {
  return el('div', { class: 'page-head' }, el('h1', {}, title), href ? el('a', { href }, linkText) : null);
}

/** 주소에 맞는 화면을 보여줘요. path 예) 'acast/3/sns' */
async function showPage(path) {
  const view = $('#view-page');
  const startHash = location.hash;
  const [id, no, part] = path.split('/');
  document.title = 'castfile';

  if (!isGithubId(id)) {
    view.replaceChildren(pageHead('주소가 올바르지 않아요.'));
    return;
  }
  if (!pageCache.has(id)) view.replaceChildren(pageHead('불러오는 중…'));

  let page;
  try {
    page = await fetchPage(id);
  } catch (error) {
    if (location.hash === startHash) view.replaceChildren(pageHead(error.message));
    return;
  }
  // 읽는 동안 다른 주소로 옮겨갔으면 아무것도 안 해요
  if (location.hash !== startHash) return;

  const home = '#@' + id;
  if (!no) {
    document.title = `@${id} - castfile`;
    renderPageList(id, page, '');
    return;
  }

  const character = page.characters.find((c) => String(c.no) === no);
  if (!character) {
    view.replaceChildren(pageHead('이 캐릭터는 지금 공개되어 있지 않아요.', home, '목록 보기'));
    return;
  }
  document.title = `${nameOf(character)} - castfile`;
  const card = part === 'sns'
    ? snsCard(character, { chartHref: `${home}/${no}` })
    : chartCard(character, `${home}/${no}/sns`);
  view.replaceChildren(pageHead(nameOf(character), home, `@${id}의 캐릭터 모두 보기`), el('div', { class: 'page-card' }, card));
}

// 캐릭터 목록. folderId가 빈 글자면 전체를 보여줘요.
function renderPageList(id, page, folderId) {
  const chip = (value, name) => el('button', {
    type: 'button', 'aria-pressed': String(value === folderId), onclick: () => renderPageList(id, page, value),
  }, name);
  const list = page.characters.filter((c) => !folderId || c.folderId === folderId);

  $('#view-page').replaceChildren(
    pageHead(`@${id}의 캐릭터`),
    page.folders.length ? el('div', { class: 'chips' }, chip('', '전체'), ...page.folders.map((f) => chip(f.id, f.name))) : '',
    el('div', { class: 'page-grid' },
      ...list.map((c) => el('a', { class: 'page-item', href: `#@${id}/${c.no}` },
        c.chart.photo ? el('img', { src: c.chart.photo, alt: '' }) : el('div', { class: 'no-photo' }, chartIcon()),
        el('strong', {}, nameOf(c)),
        el('small', {}, c.chart.intro))),
      list.length === 0 ? el('p', { class: 'empty' }, '아직 캐릭터가 없어요.') : null),
  );
}

/* ---------- '내 페이지 만들기' 창 ---------- */

// 내 페이지 주소. location.href에서 # 앞부분만 떼어 써요.
function myPageLink() {
  const id = state.githubId.trim().replace(/^@/, '');
  return isGithubId(id) ? `${location.href.split('#')[0]}#@${id}` : '';
}

function renderPageLink() {
  $('#page-link').textContent = myPageLink();
  $('#page-copy').disabled = !myPageLink();
}

function openPageDialog() {
  $('#page-picks').replaceChildren(...state.characters.map((c) => {
    const box = el('input', { type: 'checkbox' });
    box.checked = c.isPublic;
    box.addEventListener('change', () => { c.isPublic = box.checked; scheduleSave(); });
    return el('label', {}, box, nameOf(c));
  }));
  $('#github-id').value = state.githubId;
  renderPageLink();
  $('#page-dialog').showModal();
}

// 고른 캐릭터만 담아서 castfile.json을 만들어요
function savePageFile() {
  const characters = state.characters.filter((c) => c.isPublic);
  if (characters.length === 0) { alertInDialog('공개할 캐릭터를 한 명 이상 골라주세요.'); return; }
  // 공개하는 캐릭터가 들어 있는 폴더만 넣어요. 비공개 폴더 이름이 새어나가지 않게요.
  const folders = state.folders.filter((f) => characters.some((c) => c.folderId === f.id));
  const text = JSON.stringify({
    app: 'castfile', version: 1, type: 'page', folders,
    // 쓰다 만 글(draft)은 빼고 필요한 것만 골라 담아요
    characters: characters.map((c) => ({ no: c.no, folderId: c.folderId, chart: c.chart, sns: c.sns })),
  });
  const blob = new Blob([text], { type: 'application/json' });
  // 깃허브 웹사이트에서는 파일 하나를 25MB까지만 올릴 수 있어요
  if (blob.size > 25 * 1024 * 1024) { alertInDialog('파일이 25MB를 넘어서 깃허브에 올릴 수 없어요. 캐릭터나 사진을 줄여주세요.'); return; }
  download(blob, PAGE_FILE);
}

// 창(dialog)이 떠 있으면 알림이 창 뒤에 가려져요. 그래서 버튼 글자로 잠깐 알려줘요.
function alertInDialog(message, button = $('#page-save'), original = 'castfile.json 저장') {
  button.textContent = message;
  setTimeout(() => { button.textContent = original; }, 3000);
}

async function copyPageLink() {
  const button = $('#page-copy');
  try {
    await navigator.clipboard.writeText(myPageLink());
    alertInDialog('복사했어요', button, '링크 복사');
  } catch (error) {
    alertInDialog('복사 실패. 위 링크를 직접 복사해주세요.', button, '링크 복사');
  }
}

function setupPage() {
  $('#page-open').addEventListener('click', openPageDialog);
  $('#page-close').addEventListener('click', () => $('#page-dialog').close());
  $('#page-save').addEventListener('click', savePageFile);
  $('#page-copy').addEventListener('click', copyPageLink);
  $('#github-id').addEventListener('input', (event) => {
    state.githubId = event.target.value;
    renderPageLink();
    scheduleSave();
  });
}
