/* ==========================================================
   sns.js - 1-2 SNS 만들기 화면
   쓰는 중인 글은 character.draft에 담아서 같이 자동 저장해요.
   ========================================================== */

function renderSnsPreview() {
  $('#sns-preview').replaceChildren(snsCard(current(), { chartHref: '#chart', onEdit: editPost, onRemove: removePost }));
}

function renderSns() {
  const { sns, draft } = current();
  $('#sns-name').value = sns.name;
  $('#sns-bio').value = sns.bio;
  $('#avatar-text').textContent = sns.avatar ? '사진 바꾸기' : '내 기기에서 사진 선택';
  $('#avatar-remove').hidden = !sns.avatar;

  // 글 쓰는 칸. editingId가 있으면 "새 글"이 아니라 "글 수정" 상태예요.
  const editing = Boolean(draft.editingId);
  $('#post-title').textContent = editing ? '글 수정' : '새 글';
  $('#post-save').textContent = editing ? '수정 완료' : '글 추가';
  $('#post-cancel').hidden = !editing;
  $('#post-time').value = draft.time;
  $('#post-text').value = draft.text;
  $('#post-image-text').textContent = draft.image ? '그림 첨부됨 (바꾸기)' : '그림 첨부';
  $('#post-image-remove').hidden = !draft.image;
  renderSnsPreview();
}

// 화면을 새로 그리고 저장까지
function snsChanged() {
  renderSns();
  scheduleSave();
}

async function editPost(id) {
  const character = current();
  const { draft } = character;
  // 쓰던 새 글이 있으면 사라지니까 먼저 물어봐요
  if (!draft.editingId && (draft.text.trim() || draft.image) && !(await ask('쓰던 새 글이 있어요. 지우고 이 글을 수정할까요?'))) return;
  const post = character.sns.posts.find((p) => p.id === id);
  character.draft = { time: post.time, text: post.text, image: post.image, editingId: id };
  snsChanged();
  $('#post-text').focus();
}

async function removePost(id) {
  const character = current();
  if (!(await ask('이 글을 삭제할까요?'))) return;
  character.sns.posts = character.sns.posts.filter((p) => p.id !== id); // 이 글만 빼고 남기기
  if (character.draft.editingId === id) character.draft = emptyDraft();
  snsChanged();
}

function savePost() {
  const { sns, draft } = current();
  if (!draft.text.trim() && !draft.image) { toast('글이나 그림을 넣어주세요.'); return; }
  const data = { time: cleanTime(draft.time), text: draft.text, image: draft.image };
  const old = sns.posts.find((p) => p.id === draft.editingId);
  if (old) Object.assign(old, data); // 수정: 원래 글에 덮어쓰기
  else if (sns.posts.length >= 500) { toast('글은 500개까지 넣을 수 있어요.'); return; }
  else sns.posts.push({ id: newId(), ...data });
  current().draft = emptyDraft();
  snsChanged();
}

function setupSns() {
  $('#sns-name').addEventListener('input', (e) => { current().sns.name = e.target.value; renderSnsPreview(); scheduleSave(); });
  $('#sns-bio').addEventListener('input', (e) => { current().sns.bio = e.target.value; renderSnsPreview(); scheduleSave(); });
  $('#post-time').addEventListener('input', (e) => { current().draft.time = e.target.value; scheduleSave(); });
  $('#post-text').addEventListener('input', (e) => { current().draft.text = e.target.value; scheduleSave(); });

  onFile('#avatar-input', async (file, character) => { character.sns.avatar = await shrinkImage(file, 400); snsChanged(); });
  onFile('#post-image', async (file, character) => { character.draft.image = await shrinkImage(file, 900); snsChanged(); });
  $('#avatar-remove').addEventListener('click', () => { current().sns.avatar = ''; snsChanged(); });
  $('#post-image-remove').addEventListener('click', () => { current().draft.image = ''; snsChanged(); });
  $('#post-save').addEventListener('click', savePost);
  $('#post-cancel').addEventListener('click', () => { current().draft = emptyDraft(); snsChanged(); });

  onSave('#sns-png', async () => {
    const character = current();
    download(await snsPng(character), 'castfile_sns_' + safeFileName(snsNameOf(character)) + '.png');
  });
  onSave('#sns-html', () => saveHomepage(current(), 'sns'));
  onSave('#sns-json', () => saveSnsFile(current()));
}
