/* ==========================================================
   files.js - 파일로 저장하기 / 파일 불러오기
   ========================================================== */

// 파일을 내려받게 해요. 보이지 않는 다운로드 링크를 만들어서 대신 눌러주는 방식이에요.
function download(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = el('a', { href: url, download: fileName });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/* ---------- 작업 파일 (JSON) ----------
   JSON은 데이터만 담는 글자 형식이에요. 프로그램 코드가 들어갈 수 없어서
   SNS 연결 파일을 HTML 대신 JSON으로 정했어요. type으로 어떤 파일인지 구분해요. */
const APP_NAMES = ['castfile', 'charchart']; // charchart는 예전 이름. 그때 저장한 파일도 열 수 있게 남겨둬요.

function saveJson(type, data, fileName) {
  const text = JSON.stringify({ app: 'castfile', version: 1, type, ...data }, null, 2);
  download(new Blob([text], { type: 'application/json' }), fileName + '.json');
}

function saveCharacterFile(character) {
  saveJson('character', { chart: character.chart, sns: character.sns }, 'castfile_' + safeFileName(nameOf(character)));
}
function saveSnsFile(character) {
  saveJson('sns', { sns: character.sns }, 'castfile_sns_' + safeFileName(snsNameOf(character)));
}
function saveBackup() {
  const day = new Date().toLocaleDateString('sv-SE'); // 스웨덴 표기가 2026-12-28 모양이라서 써요
  saveJson('backup', {
    folders: state.folders,
    characters: state.characters.map((c) => ({ folderId: c.folderId, chart: c.chart, sns: c.sns })),
  }, 'castfile_backup_' + day);
}

/**
 * 작업 파일 불러오기
 * - 캐릭터 파일, 백업 파일: 새 캐릭터로 "추가"해요. (지금 있는 걸 덮어쓰지 않아요)
 * - SNS 파일: 지금 캐릭터의 SNS로 연결해요.
 * onlySns가 true면 캐릭터 파일을 넣어도 그 안의 SNS만 가져와요.
 */
async function importFile(file, onlySns = false) {
  if (file.size > 50 * 1024 * 1024) throw new Error('파일이 너무 커요. 50MB까지 불러올 수 있어요.');
  let data;
  try {
    data = JSON.parse(await file.text());
  } catch (error) {
    throw new Error('castfile에서 저장한 작업 파일(.json)이 아니에요.');
  }
  if (!data || !APP_NAMES.includes(data.app)) throw new Error('castfile에서 저장한 작업 파일(.json)이 아니에요.');

  // 파일 내용은 그대로 쓰지 않고, 꼭 safe.js의 clean 함수로 검사해서 써요
  if (data.type === 'sns' || (onlySns && data.type === 'character')) {
    const character = current();
    const hasSns = character.sns.posts.length > 0 || character.sns.name || character.sns.bio || character.sns.avatar;
    if (hasSns && !(await ask(`${nameOf(character)}의 지금 SNS 내용이 불러온 내용으로 바뀌어요. 계속할까요?`))) return;
    character.sns = cleanSns(data.sns);
    character.draft = emptyDraft();
    toast('SNS를 연결했어요.');
  } else if (onlySns) {
    throw new Error('SNS 화면에서 저장한 파일을 넣어주세요.');
  } else if (data.type === 'character') {
    const character = makeCharacter(cleanChart(data.chart), cleanSns(data.sns));
    state.characters.push(character);
    state.currentId = character.id;
    toast(nameOf(character) + ' 파일을 새 캐릭터로 불러왔어요.');
  } else if (data.type === 'backup' || data.type === 'page') {
    // 폴더 id는 새로 만들고, 옛날 id → 새 id 짝을 Map에 적어둬요
    const folderIds = new Map();
    cleanList(data.folders, 100).forEach((folder) => {
      const name = cleanText(folder.name, 30, '폴더');
      let mine = state.folders.find((f) => f.name === name); // 같은 이름의 폴더가 있으면 합쳐요
      if (!mine) { mine = { id: newId(), name }; state.folders.push(mine); }
      folderIds.set(folder.id, mine.id);
    });
    const list = cleanList(data.characters, 1000);
    list.forEach((c) => state.characters.push(makeCharacter(cleanChart(c.chart), cleanSns(c.sns), folderIds.get(c.folderId) || '')));
    toast(`캐릭터 ${list.length}명을 불러왔어요.`);
  } else {
    throw new Error('알 수 없는 종류의 파일이에요.');
  }
  renderAll();
  scheduleSave();
}

/* ---------- 홈페이지용 파일 (HTML) ----------
   사진, 디자인까지 전부 한 파일에 들어가요. 이 파일만 올리면 돼요.
   차트와 SNS를 둘 다 넣을 때는 CSS의 :target으로 화면을 바꿔요.
   주소 끝이 #castfile-sns이면 SNS가 보이고, 아니면 차트가 보여요. (자바스크립트 없이 동작) */
const EXPORT_CSS = `
body { margin: 0; padding: 40px 12px; background: #e3e5e7; }
#castfile-sns.with-chart { display: none; }
#castfile-sns.with-chart:target { display: block; }
#castfile-sns.with-chart:target ~ #castfile-chart { display: none; }
`;

function saveHomepage(character, kind) {
  // 화면에 안 보이는 새 HTML 문서를 하나 만들어요. 제목도 글자로 안전하게 들어가요.
  const doc = document.implementation.createHTMLDocument('');
  doc.documentElement.lang = 'ko';
  doc.title = kind === 'sns' ? snsNameOf(character) : nameOf(character);
  doc.head.append(
    el('meta', { name: 'viewport', content: 'width=device-width, initial-scale=1' }),
    el('meta', { 'http-equiv': 'Content-Security-Policy', content: "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src data:" }),
    el('link', { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+KR:wght@400;700&display=swap' }),
  );

  if (kind === 'sns') {
    doc.body.append(snsCard(character));
  } else {
    // SNS 아이디가 있을 때만 SNS를 같이 넣어요
    if (handleOf(character)) {
      doc.body.append(el('div', { id: 'castfile-sns', class: 'with-chart' }, snsCard(character, { chartHref: '#castfile-chart' })));
    }
    doc.body.append(el('div', { id: 'castfile-chart' }, chartCard(character, '#castfile-sns')));
    const script = doc.createElement('script');
    script.textContent = '(' + setupCopy.toString() + ')();'; // 복사 버튼 함수를 글자로 바꿔 넣기
    doc.body.append(script);
  }

  // <meta charset>은 문서 맨 앞에 있어야 한글이 안 깨져요
  doc.head.prepend(el('meta', { charset: 'utf-8' }));
  // 디자인은 우리가 쓴 고정된 글자라서 마지막에 끼워 넣어요. (이 페이지의 CSP가 <style> 태그를 막기 때문)
  const html = '<!doctype html>\n' + doc.documentElement.outerHTML
    .replace('</head>', () => `<style>${CARD_CSS}${EXPORT_CSS}</style></head>`);
  const name = (kind === 'sns' ? 'castfile_sns_' : 'castfile_') + safeFileName(doc.title);
  download(new Blob([html], { type: 'text/html' }), name + '.html');
}
