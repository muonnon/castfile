/* ==========================================================
   safe.js - 안전하게 화면을 만들고, 들어온 데이터를 검사하는 도구
   ========================================================== */

// document.querySelector를 매번 쓰기 길어서 줄인 함수. $('#note') → id가 note인 태그
const $ = (selector) => document.querySelector(selector);

/**
 * HTML 태그를 하나 만들어요.
 * 예) el('p', { class: 'hello' }, '안녕') → <p class="hello">안녕</p>
 *
 * [보안] 글자는 무조건 "글자"로만 들어가요. (innerHTML을 쓰지 않아요)
 * 그래서 누가 이름 칸에 <script>를 써도 실행되지 않고 그대로 글자로 보여요.
 */
function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === false || value === null || value === undefined) continue; // 값이 없으면 건너뛰기
    if (key === 'onclick') node.addEventListener('click', value);
    else node.setAttribute(key, value === true ? '' : value);
  }
  // append는 글자를 받으면 태그가 아니라 글자로 넣어줘요. null은 걸러내요.
  node.append(...children.filter((child) => child !== null && child !== undefined));
  return node;
}

// 겹치지 않는 id 만들기
function newId() {
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

/* ---------- 데이터 검사 ----------
   불러온 파일은 남이 만들었거나 망가졌을 수 있어요.
   그래서 "맞는 모양인 것만" 골라서 새 객체로 옮겨 담아요. 모르는 값은 버려져요. */

// 글자인지 확인하고, 너무 길면 잘라요
function cleanText(value, max, fallback = '') {
  return typeof value === 'string' ? value.slice(0, max) : fallback;
}

// 그림은 data:image/... 형식(파일 내용이 통째로 든 글자)만 허용해요. 외부 주소는 안 받아요.
const IMAGE_PATTERN = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
function cleanImage(value) {
  if (typeof value !== 'string' || value.length > 4000000) return '';
  return IMAGE_PATTERN.test(value) ? value : '';
}

// 배열인지 확인하고, 너무 많으면 앞에서부터 max개만 써요
function cleanList(value, max) {
  return Array.isArray(value) ? value.slice(0, max).filter((item) => item && typeof item === 'object') : [];
}

function cleanTime(value) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : '12:00';
}

function cleanSns(raw) {
  const sns = raw && typeof raw === 'object' ? raw : {};
  return {
    avatar: cleanImage(sns.avatar),
    name: cleanText(sns.name, 40),
    bio: cleanText(sns.bio, 200),
    posts: cleanList(sns.posts, 500).map((post) => ({
      id: newId(),
      time: cleanTime(post.time),
      text: cleanText(post.text, 2000),
      image: cleanImage(post.image),
    })),
  };
}

function cleanChart(raw) {
  const chart = raw && typeof raw === 'object' ? raw : {};
  return {
    // 제목 기능이 생기기 전에 저장한 데이터에는 title이 없어요. 그럴 땐 원래 있던 문구를 써요.
    title: cleanText(chart.title, 40, '캐릭터 차트'),
    photo: cleanImage(chart.photo),
    rows: cleanList(chart.rows, 30).map((row) => ({
      label: cleanText(row.label, 20),
      value: cleanText(row.value, 200),
    })),
    snsId: cleanText(chart.snsId, 40),
    introLabel: cleanText(chart.introLabel, 20, '진단명'),
    intro: cleanText(chart.intro, 200),
    noteLabel: cleanText(chart.noteLabel, 20, '소견'),
    note: cleanText(chart.note, 20000),
    promptLabel: cleanText(chart.promptLabel, 20, '이미지 프롬프트'),
    prompt: cleanText(chart.prompt, 20000),
  };
}

// 캐릭터 페이지 파일(남의 깃허브에서 읽어온 것) 검사
function cleanPage(raw) {
  return {
    folders: cleanList(raw.folders, 100).map((f) => ({ id: cleanText(f.id, 40), name: cleanText(f.name, 30, '폴더') })),
    characters: cleanList(raw.characters, 1000).map((c, index) => ({
      no: Number.isInteger(c.no) && c.no > 0 ? c.no : index + 1,
      folderId: cleanText(c.folderId, 40),
      chart: cleanChart(c.chart),
      sns: cleanSns(c.sns),
    })),
  };
}

// 깃허브 아이디 규칙: 영어, 숫자, -만 쓰고 39자까지
function isGithubId(value) {
  return /^[a-z\d][a-z\d-]{0,38}$/i.test(value);
}

// 파일 이름에 못 쓰는 글자를 _로 바꿔요
function safeFileName(name) {
  return name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/^\.+/, '').trim().slice(0, 40) || 'character';
}
