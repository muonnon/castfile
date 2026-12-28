/* ==========================================================
   folder.js - 2-1 모아보기 화면 (파일 탐색기 모양)
   ========================================================== */

let openFolder = ''; // 지금 연 폴더의 id. 빈 글자면 "전체"

// SVG(코드로 그리는 그림)는 createElement 말고 createElementNS로 만들어야 해요
function svg(width, height, viewBox, shapes) {
  const NS = 'http://www.w3.org/2000/svg';
  const root = document.createElementNS(NS, 'svg');
  const setAll = (node, attrs) => Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, v));
  setAll(root, { width, height, viewBox, 'aria-hidden': 'true' });
  shapes.forEach(([tag, attrs]) => {
    const shape = document.createElementNS(NS, tag);
    setAll(shape, attrs);
    root.append(shape);
  });
  return root;
}
const folderIcon = () => svg(20, 16, '0 0 22 18', [
  ['path', { d: 'M1 3a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2z', fill: '#6b7177' }],
]);
const chartIcon = () => svg(74, 92, '0 0 84 104', [
  ['rect', { x: 1, y: 8, width: 82, height: 95, rx: 7, fill: '#8d9298' }],
  ['rect', { x: 9, y: 19, width: 66, height: 76, fill: '#ffffff' }],
  ['rect', { x: 26, y: 1, width: 32, height: 14, rx: 4, fill: '#c9cdd1', stroke: '#6b7177' }],
  ['rect', { x: 15, y: 27, width: 22, height: 28, fill: '#d5d8db' }],
  ['path', { d: 'M43 31h25M43 41h25M43 51h17M15 65h53M15 74h53M15 83h34', stroke: '#a3a8ad', 'stroke-width': 2.5 }],
]);

function selectCharacter(id) {
  state.currentId = id;
  renderAll();
  scheduleSave();
}

function renderFolderList() {
  const button = (id, name) => el('button', {
    type: 'button', 'aria-pressed': String(openFolder === id),
    onclick: () => { openFolder = id; renderFolder(); },
  }, folderIcon(), name);

  $('#folder-list').replaceChildren(
    button('', '전체'),
    ...state.folders.map((f) => button(f.id, f.name)),
    // 폴더를 연 상태에서만 이름 변경/삭제가 보여요
    ...(openFolder ? [el('div', { class: 'folder-edit' },
      el('button', { type: 'button', onclick: renameFolder }, '이름 변경'),
      el('button', { type: 'button', onclick: removeFolder }, '폴더 삭제'))] : []),
  );
}

function renderGrid() {
  const word = $('#search').value.trim().toLowerCase();
  const list = state.characters.filter((c) => (!openFolder || c.folderId === openFolder) && nameOf(c).toLowerCase().includes(word));
  const items = list.map((c) => {
    const item = el('button', {
      type: 'button', class: 'char-item', 'aria-pressed': String(c.id === state.currentId),
      onclick: () => {
        // 이미 선택된 걸 한 번 더 누르면 차트를 열어요 (= 더블클릭으로 열기)
        if (c.id === state.currentId) location.hash = '#chart';
        else selectCharacter(c.id);
      },
    }, chartIcon(), el('span', {}, nameOf(c)));
    return item;
  });
  $('#char-grid').replaceChildren(...(items.length ? items : [el('p', { class: 'empty' }, word ? '찾는 캐릭터가 없어요.' : '이 폴더는 비어 있어요.')]));
  $('#folder-count').textContent = `${list.length}개 항목`;
}

function renderDetail() {
  const character = current();
  const photo = character.chart.photo;

  // 폴더 옮기기 선택칸
  const select = el('select', { 'aria-label': '폴더 옮기기' },
    el('option', { value: '' }, '폴더 없음'),
    ...state.folders.map((f) => el('option', { value: f.id }, f.name)));
  select.value = character.folderId;
  select.addEventListener('change', () => { character.folderId = select.value; renderFolder(); scheduleSave(); });

  // 내 페이지에 공개할지 고르는 체크칸
  const publicBox = el('input', { type: 'checkbox' });
  publicBox.checked = character.isPublic;
  publicBox.addEventListener('change', () => { character.isPublic = publicBox.checked; renderPageStatus(); scheduleSave(); });

  $('#char-detail').replaceChildren(
    photo ? el('img', { src: photo, alt: nameOf(character) + ' 사진' }) : el('div', { class: 'detail-photo' }),
    el('strong', {}, nameOf(character)),
    select,
    el('label', { class: 'check' }, publicBox, '내 페이지에 공개'),
    el('a', { class: 'btn dark', href: '#chart' }, '차트 열기'),
    el('a', { class: 'btn', href: '#sns' }, 'SNS 열기'),
    el('button', { type: 'button', class: 'btn-link', onclick: () => removeCharacter(character) }, '캐릭터 삭제'),
  );
}

function renderFolder() {
  const folder = state.folders.find((f) => f.id === openFolder);
  if (!folder) openFolder = '';
  $('#folder-path').textContent = folder ? folder.name : '전체';
  renderFolderList();
  renderGrid();
  renderDetail();
  renderPageStatus();
}

async function addFolder() {
  if (state.folders.length >= 100) { toast('폴더는 100개까지 만들 수 있어요.'); return; }
  const name = await ask('새 폴더 이름', '새 폴더');
  if (!name) return;
  const folder = { id: newId(), name };
  state.folders.push(folder);
  openFolder = folder.id;
  renderFolder();
  scheduleSave();
}

async function renameFolder() {
  const folder = state.folders.find((f) => f.id === openFolder);
  const name = await ask('폴더 이름 변경', folder.name);
  if (!name) return;
  folder.name = name;
  renderFolder();
  scheduleSave();
}

async function removeFolder() {
  const id = openFolder;
  if (!(await ask('이 폴더를 삭제할까요?\n안에 있는 캐릭터는 지워지지 않고 ‘전체’에 남아요.'))) return;
  state.folders = state.folders.filter((f) => f.id !== id);
  state.characters.forEach((c) => { if (c.folderId === id) c.folderId = ''; });
  renderFolder();
  scheduleSave();
}

async function removeCharacter(character) {
  if (!(await ask(`${nameOf(character)}의 차트와 SNS를 삭제할까요?\n되돌릴 수 없어요.`))) return;
  state.characters = state.characters.filter((c) => c.id !== character.id);
  if (state.characters.length === 0) state.characters.push(makeCharacter()); // 최소 한 명은 있게
  state.currentId = current().id;
  renderAll();
  scheduleSave();
}

function setupFolder() {
  $('#search').addEventListener('input', renderGrid);
  $('#folder-new').addEventListener('click', addFolder);
  onSave('#backup', saveBackup);
  $('#char-new').addEventListener('click', () => {
    const character = makeCharacter(null, null, openFolder); // 지금 연 폴더 안에 만들어요
    state.characters.push(character);
    selectCharacter(character.id);
    location.hash = '#chart';
  });
}
