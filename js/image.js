/* ==========================================================
   image.js - 사진 줄이기 + PNG 이미지로 저장하기
   둘 다 <canvas>(자바스크립트로 그리는 도화지)를 사용해요.
   ========================================================== */

// 주소나 data: 글자로 그림을 불러와요. 다 불러오면 다음으로 넘어가요.
function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('그림을 읽지 못했어요.'));
    image.src = src;
  });
}

/**
 * 고른 사진을 긴 쪽이 maxSize가 되게 줄이고 JPEG로 바꿔요.
 * - 저장 공간을 아껴요.
 * - [보안] 도화지에 새로 그리면 사진 속에 숨은 정보(찍은 장소 등)가 사라져요.
 * - 사진은 서버로 보내지 않아요. 전부 브라우저 안에서 처리돼요.
 */
async function shrinkImage(file, maxSize) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw new Error('PNG, JPG, WEBP 사진만 넣을 수 있어요.');
  if (file.size > 30 * 1024 * 1024) throw new Error('30MB보다 작은 사진을 골라주세요.');
  const url = URL.createObjectURL(file); // 파일을 가리키는 임시 주소
  try {
    const image = await loadImage(url);
    const ratio = Math.min(1, maxSize / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; // JPEG는 투명을 못 담아서 흰 바탕을 먼저 깔아요
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.85);
  } finally {
    URL.revokeObjectURL(url); // 다 쓴 임시 주소 정리
  }
}

/* ---------- 여기부터 PNG 그리기 ----------
   높이는 글 길이에 따라 달라져요. 그래서
   1) 무엇을 어디에 그릴지 "할 일 목록"(jobs)에 적으면서 높이를 계산하고
   2) 도화지 크기를 정한 다음, 목록대로 그려요. */

const FONT = '"IBM Plex Sans KR", sans-serif';

class Painter {
  constructor() {
    this.jobs = [];
    this.ctx = document.createElement('canvas').getContext('2d'); // 글자 너비 재는 용도
  }

  // 네모 (r은 모서리 둥글기)
  rect(x, y, w, h, color, r = 0) {
    this.jobs.push((ctx) => { ctx.fillStyle = color; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); });
  }

  // 그림을 칸에 꽉 차게 넣어요. 넘치는 부분은 잘라요. (CSS의 object-fit: cover)
  image(img, x, y, w, h, r = 0) {
    this.jobs.push((ctx) => {
      const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
      const iw = img.naturalWidth * scale;
      const ih = img.naturalHeight * scale;
      ctx.save();
      ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.clip();
      ctx.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
      ctx.restore();
    });
  }

  // 긴 글을 너비에 맞춰 여러 줄로 나눠요
  wrap(text, width) {
    const lines = [];
    for (const paragraph of text.split('\n')) {
      let line = '';
      // 영어 단어는 통째로, 나머지(한글 등)는 한 글자씩 조각내요.
      // 뒤에 붙은 문장부호는 앞 글자와 한 조각으로 묶어서, 줄 맨 앞에 마침표가 오지 않게 해요.
      for (let piece of paragraph.match(/[A-Za-z0-9_@.,'-]+[!?…)\]"'’”]*|\s|[^][.,!?…)\]"'’”]*/gu) || []) {
        if (this.ctx.measureText(line + piece).width > width) {
          if (line) { lines.push(line); line = ''; }
          if (piece === ' ') continue;
          // 단어 하나가 한 줄보다 길면 글자 단위로 잘라요
          while (piece.length > 1 && this.ctx.measureText(piece).width > width) {
            let n = piece.length;
            while (n > 1 && this.ctx.measureText(piece.slice(0, n)).width > width) n -= 1;
            lines.push(piece.slice(0, n));
            piece = piece.slice(n);
          }
        }
        line += piece;
      }
      lines.push(line);
    }
    return lines;
  }

  // 글을 쓰고, 차지한 높이를 돌려줘요
  text(text, x, y, { size = 15, weight = 400, color = '#26292d', width = 9999, line = size * 1.5, align = 'left' } = {}) {
    const font = `${weight} ${size}px ${FONT}`;
    this.ctx.font = font;
    const lines = this.wrap(text, width);
    this.jobs.push((ctx) => {
      ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align;
      // size * 0.36: 글자가 줄 가운데에 오도록 살짝 내리는 값
      lines.forEach((value, i) => ctx.fillText(value, x, y + line * i + line / 2 + size * 0.36));
    });
    return lines.length * line;
  }

  // 할 일 목록대로 그려서 PNG 파일로 만들어요
  async toPng(width, height) {
    // 선명하게 2배로. 단, 글이 아주 길면 휴대폰이 못 그리니까 배율을 낮춰요.
    const scale = Math.min(2, Math.sqrt(16000000 / (width * height)), 16000 / height);
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(width * scale);
    canvas.height = Math.floor(height * scale);
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);
    this.jobs.forEach((job) => job(ctx));
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('이미지를 만들지 못했어요.'))), 'image/png');
    });
  }
}

// 이미지에 쓸 글자의 폰트를 미리 받아요. 인터넷이 없으면 기본 폰트로 그려요.
async function loadFonts(text) {
  try {
    await Promise.all([400, 700].map((weight) => document.fonts.load(`${weight} 16px ${FONT}`, text)));
  } catch (error) { /* 기본 폰트 사용 */ }
}

// 차트를 PNG로. 이미지용 프롬프트와 복사하기 버튼은 일부러 안 그려요.
async function chartPng(character) {
  const chart = character.chart;
  const handle = handleOf(character);
  await loadFonts('No.0123456789' + chart.title + handle + chart.introLabel + chart.intro + chart.noteLabel + chart.note + chart.rows.map((r) => r.label + r.value).join(''));

  const content = new Painter(); // 글과 사진
  const left = 50;               // 종이 안쪽 왼쪽 끝
  const inner = 420;             // 종이 안쪽 너비
  let y = 92;                    // 지금 그리는 높이. 그릴 때마다 아래로 내려가요.

  const titleH = content.text(chart.title, left, y, { size: 22, weight: 700, width: 340 }); // 제목이 길면 두 줄이 될 수 있어요
  content.text('No. ' + String(character.no).padStart(3, '0'), left + inner, y + 8, { size: 13, color: '#5b6167', align: 'right' });
  y += titleH + 10;
  content.rect(left, y, inner, 2, '#26292d');
  y += 22;

  if (chart.photo) content.image(await loadImage(chart.photo), left, y, 140, 176);
  else content.rect(left, y, 140, 176, '#e3e5e7');

  let rowY = y;
  chart.rows.forEach((row, i) => {
    const labelH = content.text(row.label, 210, rowY + 9, { color: '#5b6167', width: 72 });
    const valueH = content.text(row.value, 292, rowY + 9, { width: 178, weight: i === 0 ? 700 : 400 });
    rowY += Math.max(labelH, valueH) + 18;
    content.rect(210, rowY, 260, 1, '#d5d8db');
    rowY += 1;
  });
  if (handle) rowY += 10 + content.text(handle, 210, rowY + 10, { weight: 700, color: '#a63232', width: 260 });
  y = Math.max(y + 176, rowY) + 20;

  y += content.text(chart.introLabel, left, y, { size: 13, weight: 700, color: '#5b6167', width: inner });
  y += content.text(chart.intro, left, y, { size: 20, width: inner }) + 20;
  y += content.text(chart.noteLabel, left, y, { size: 13, weight: 700, color: '#5b6167', width: inner }) + 8;

  // 소견 칸: 글 높이를 먼저 알아야 배경 네모를 그릴 수 있어서 글을 따로 적어둬요
  const note = new Painter();
  const noteH = Math.max(150, note.text(chart.note, left + 16, y + 16, { width: inner - 32, line: 25.5 }) + 32);
  content.rect(left, y, inner, noteH, '#d5d8db', 6);
  content.rect(left + 1, y + 1, inner - 2, noteH - 2, '#f6f7f7', 5);
  content.jobs.push(...note.jobs);
  y += noteH + 30;

  // 이제 전체 높이를 아니까 클립보드와 종이를 맨 뒤에 깔아요
  const back = new Painter();
  back.rect(0, 14, 520, y + 20 - 14, '#8d9298', 14);
  back.rect(20, 62, 480, y - 62, '#ffffff');
  back.rect(180, 0, 160, 44, '#6b7177', [10, 10, 4, 4]);
  back.rect(181, 1, 158, 42, '#c9cdd1', [9, 9, 3, 3]);
  back.jobs.push(...content.jobs);
  return back.toPng(520, y + 20);
}

// SNS를 PNG로
async function snsPng(character) {
  const sns = character.sns;
  const name = snsNameOf(character);
  const handle = handleOf(character);
  const posts = sortedPosts(sns);
  await loadFonts('오늘의기록0123456789:' + name + handle + sns.bio + posts.map((p) => p.text).join(''));

  const content = new Painter();
  // 프로필 글 높이를 먼저 재고, 사진(88)과 나란히 가운데로 맞춰요
  const measure = new Painter();
  const drawProfile = (painter, top) => {
    let h = painter.text(name, 136, top, { size: 22, weight: 700, color: '#fff', width: 396 });
    if (handle) h += painter.text(handle, 136, top + h, { color: '#fff', width: 396 });
    if (sns.bio) h += painter.text(sns.bio, 136, top + h, { color: '#fff', width: 396 });
    return h;
  };
  const textH = drawProfile(measure, 0);
  const profileH = Math.max(88, textH) + 52;
  content.rect(0, 0, 560, profileH, '#4a5057', [10, 10, 0, 0]);
  if (sns.avatar) content.image(await loadImage(sns.avatar), 28, (profileH - 88) / 2, 88, 88, 10);
  else content.rect(28, (profileH - 88) / 2, 88, 88, '#d5d8db', 10);
  drawProfile(content, (profileH - textH) / 2);

  let y = profileH + 24;
  y += content.text('오늘의 기록', 28, y, { size: 17, weight: 700 }) + 18;
  for (const post of posts) {
    const top = y;
    content.text(post.time, 28, y, { weight: 700 });
    if (post.text) y += content.text(post.text, 110, y, { width: 422 });
    if (post.image) {
      const img = await loadImage(post.image);
      const scale = Math.min(1, 422 / img.naturalWidth, 420 / img.naturalHeight);
      y += 10;
      content.image(img, 110, y, img.naturalWidth * scale, img.naturalHeight * scale, 6);
      y += img.naturalHeight * scale;
    }
    y += 26;
    content.rect(86, top, 2, y - top, '#c3c7cb');
  }
  y += 32;

  const back = new Painter();
  back.rect(0, 0, 560, y, '#ffffff', 10);
  back.jobs.push(...content.jobs);
  return back.toPng(560, y);
}
