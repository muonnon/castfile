/* ==========================================================
   app.js - 전체를 묶고 시작하는 파일
   ========================================================== */

/* ---------- 여러 화면에서 같이 쓰는 도구 ---------- */

// 화면 아래에 잠깐 뜨는 알림
let toastTimer = 0;
function toast(message) {
  const box = $('#toast');
  box.textContent = message;
  // popover는 묻는 창이 떠 있어도 그 위에 보여요. 닫았다 다시 열어야 맨 위로 올라와요.
  if (box.matches(':popover-open')) box.hidePopover();
  box.showPopover();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.hidePopover(), 4500);
}

/**
 * 묻는 창을 띄우고 답을 기다려요. await ask(...)로 써요.
 * - ask('삭제할까요?')        → 확인이면 true, 취소면 false
 * - ask('폴더 이름', '새 폴더') → 확인이면 쓴 글자, 취소면 빈 글자
 */
function ask(message, inputValue = null) {
  const dialog = $('#ask');
  const input = $('#ask-input');
  $('#ask-title').textContent = message;
  input.hidden = inputValue === null;
  input.value = inputValue || '';
  return new Promise((resolve) => {
    let ok = false;
    $('#ask-yes').onclick = () => { ok = true; dialog.close(); };
    $('#ask-no').onclick = () => dialog.close();
    // 엔터로 확인. isComposing: 한글을 조합하는 중의 엔터는 무시해요
    input.onkeydown = (event) => {
      if (event.key !== 'Enter' || event.isComposing) return;
      event.preventDefault(); // 없으면 창이 닫힌 뒤 같은 엔터가 "새 폴더" 버튼까지 또 눌러요
      $('#ask-yes').click();
    };
    // Esc 키로 닫아도 close가 실행돼서 취소로 처리돼요
    dialog.onclose = () => resolve(inputValue === null ? ok : (ok ? input.value.trim() : ''));
    dialog.showModal();
    if (inputValue !== null) input.select();
  });
}

// 파일 고르는 칸에 할 일 연결. 고른 순간의 캐릭터를 같이 넘겨서, 처리 중에 캐릭터를 바꿔도 안 섞여요.
function onFile(selector, action) {
  document.querySelectorAll(selector).forEach((input) => {
    input.addEventListener('change', async () => {
      const file = input.files[0];
      if (!file) return;
      try { await action(file, current()); } catch (error) { toast(error.message); }
      input.value = ''; // 비워둬야 같은 파일을 또 고를 수 있어요
    });
  });
}

// 저장 버튼에 할 일 연결. 만드는 동안은 버튼을 잠가서 두 번 눌리지 않게 해요.
// failText = 실패했을 때 오류 설명 앞에 붙일 말
function onSave(selector, action, failText = '저장하지 못했어요. ') {
  const button = $(selector);
  button.addEventListener('click', async () => {
    button.disabled = true;
    try { await action(); } catch (error) { toast(failText + error.message); }
    button.disabled = false;
  });
}

/* ---------- 화면 바꾸기 ---------- */

function renderAll() {
  renderChart();
  renderSns();
  renderFolder();
}

function showTab() {
  // 주소가 #@로 시작하면 누군가의 캐릭터 페이지예요
  const isPage = location.hash.startsWith('#@');
  $('#view-page').hidden = !isPage;
  $('#tabs').hidden = isPage;
  $('#save-status').hidden = isPage;
  $('#make-mine').hidden = !isPage;
  renderSync();
  if (isPage) {
    saveNow();
    ['folder', 'chart', 'sns'].forEach((t) => { $('#view-' + t).hidden = true; });
    showPage(location.hash.slice(2)); // 앞의 #@ 두 글자를 떼고 넘겨요
    window.scrollTo(0, 0);
    return;
  }
  document.title = 'castfile';

  // 주소 끝의 #chart에서 #을 떼고 이름만 써요. 모르는 이름이면 차트로.
  const name = location.hash.slice(1);
  const tab = ['folder', 'chart', 'sns'].includes(name) ? name : 'chart';
  saveNow();   // 탭을 바꾸는 순간 바로 임시 저장
  renderAll(); // 다른 탭에서 바꾼 내용(이름, 아이디 등)도 반영
  ['folder', 'chart', 'sns'].forEach((t) => { $('#view-' + t).hidden = t !== tab; });
  document.querySelectorAll('.tabs a').forEach((a) => {
    if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  window.scrollTo(0, 0);
}

/* ---------- 시작! ---------- */

loadState();
setupChart();
setupSns();
setupFolder();
setupPublish();
setupSync();
setupCopy();
onFile('.import-input', (file) => importFile(file));

window.addEventListener('hashchange', showTab);

// 같은 사이트를 창 두 개로 열었을 때, 다른 창에서 저장한 내용을 여기에도 반영해요
window.addEventListener('storage', (event) => {
  if (event.key !== STORE_KEY || !event.newValue || dirty) return;
  loadState();
  renderAll();
});

// 파일을 엉뚱한 곳에 떨어뜨려도 브라우저가 그 파일을 열어버리지 않게 막아요
['dragover', 'drop'].forEach((type) => window.addEventListener(type, (event) => {
  if (!event.target.matches || !event.target.matches('input[type="file"]')) event.preventDefault();
}));

showTab();
$('#save-status').textContent = '자동 저장 켜짐';
checkRemote(); // 다른 기기에서 저장한 새 내용이 있는지 확인
