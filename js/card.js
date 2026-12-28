/* ==========================================================
   card.js - 데이터를 받아서 차트와 SNS 카드를 만드는 곳
   미리보기와 홈페이지용 HTML이 똑같은 함수를 써요.
   ========================================================== */

// '@@id', ' id ' 처럼 써도 '@id' 모양으로 맞춰요. 비어 있으면 빈 글자.
function handleOf(character) {
  const id = character.chart.snsId.trim().replace(/^@+/, '');
  return id ? '@' + id : '';
}

// 글을 시간순으로 정렬한 새 배열. [...배열]로 복사해서 원본 순서는 안 건드려요.
function sortedPosts(sns) {
  return [...sns.posts].sort((a, b) => a.time.localeCompare(b.time));
}

function snsNameOf(character) {
  return character.sns.name.trim() || nameOf(character);
}

// 사진이 있으면 <img>, 없으면 회색 빈칸
function photoBox(src, className, alt) {
  return src ? el('img', { class: className, src, alt }) : el('div', { class: className });
}

/** 차트 카드. snsHref = SNS 아이디를 눌렀을 때 갈 곳 */
function chartCard(character, snsHref) {
  const chart = character.chart;
  const handle = handleOf(character);

  // map: 항목 배열의 각 줄을 태그로 바꿔요
  const rows = chart.rows.map((row) => el('div', { class: 'cc-row' }, el('dt', {}, row.label), el('dd', {}, row.value)));

  return el('article', { class: 'cc-card cc-chart' },
    el('div', { class: 'cc-clip' }),
    el('div', { class: 'cc-paper' },
      el('div', { class: 'cc-head' },
        el('strong', {}, chart.title),
        el('span', { class: 'cc-small' }, 'No. ' + String(character.no).padStart(3, '0'))),
      el('div', { class: 'cc-info' },
        photoBox(chart.photo, 'cc-photo', nameOf(character) + ' 사진'),
        el('div', { class: 'cc-rows' },
          el('dl', { class: 'cc-rows' }, ...rows),
          handle ? el('a', { class: 'cc-handle', href: snsHref }, handle) : null)),
      el('div', {},
        el('div', { class: 'cc-label' }, chart.introLabel),
        el('div', { class: 'cc-intro' }, chart.intro)),
      el('div', {},
        el('div', { class: 'cc-label cc-note-label' }, chart.noteLabel),
        el('div', { class: 'cc-note' }, chart.note)),
      // 프롬프트를 썼을 때만 칸과 복사 버튼이 생겨요. (비어 있으면 null이라 안 들어가요)
      chart.prompt.trim() ? el('div', {},
        el('div', { class: 'cc-note-head' },
          el('span', { class: 'cc-label' }, chart.promptLabel),
          el('button', { class: 'cc-copy', type: 'button' }, '복사하기')),
        el('div', { class: 'cc-note cc-prompt' }, chart.prompt)) : null));
}

/**
 * SNS 카드
 * chartHref = "차트 보기"를 눌렀을 때 갈 곳 (비우면 링크를 안 넣어요)
 * onEdit, onRemove = 편집 화면에서만 쓰는 수정/삭제 버튼의 동작
 */
function snsCard(character, { chartHref = '', onEdit = null, onRemove = null } = {}) {
  const sns = character.sns;
  const posts = sortedPosts(sns).map((post) => el('div', { class: 'cc-post' },
    el('div', { class: 'cc-time' }, post.time),
    el('div', { class: 'cc-post-body' },
      el('div', { class: 'cc-post-text' }, post.text),
      post.image ? el('img', { class: 'cc-post-image', src: post.image, alt: '첨부한 그림' }) : null,
      onEdit ? el('div', { class: 'cc-tools' },
        el('button', { type: 'button', onclick: () => onEdit(post.id) }, '수정'),
        el('button', { type: 'button', onclick: () => onRemove(post.id) }, '삭제')) : null)));

  const handle = handleOf(character);
  return el('article', { class: 'cc-card cc-sns' },
    el('div', { class: 'cc-profile' },
      photoBox(sns.avatar, 'cc-avatar', '프로필 사진'),
      el('div', {},
        el('div', { class: 'cc-profile-name' }, snsNameOf(character)),
        handle ? el('div', {}, handle) : null,
        sns.bio ? el('div', {}, sns.bio) : null,
        chartHref ? el('a', { href: chartHref }, '차트 보기') : null)),
    el('div', { class: 'cc-posts' },
      el('div', { class: 'cc-posts-title' }, '오늘의 기록'),
      ...posts,
      posts.length === 0 ? el('div', { class: 'cc-small' }, '아직 글이 없어요.') : null));
}

/**
 * 복사하기 버튼의 동작.
 * 이 함수는 홈페이지용 HTML 안에도 글자로 복사돼 들어가요.
 * 그래서 이 함수 안에서는 다른 파일의 함수를 쓰면 안 돼요!
 */
function setupCopy() {
  document.addEventListener('click', async (event) => {
    const button = event.target.closest('.cc-copy');
    if (!button) return; // 복사 버튼이 아닌 곳을 누른 경우
    const text = button.closest('.cc-chart').querySelector('.cc-prompt').textContent;
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch (error) {
      // 위 기능이 막힌 곳(예: 내 컴퓨터에서 바로 연 파일)에서는 예전 방식으로 복사해요
      const box = document.createElement('textarea');
      box.value = text;
      document.body.append(box);
      box.select();
      ok = document.execCommand('copy');
      box.remove();
    }
    button.textContent = ok ? '복사했어요' : '복사 실패';
    setTimeout(() => { button.textContent = '복사하기'; }, 1500);
  });
}
