/* ==========================================================
   chart.js - 1-1 차트 만들기 화면
   흐름: 입력칸에 글을 씀 → state(데이터)를 바꿈 → 미리보기를 다시 그림 → 자동 저장
   ========================================================== */

// 입력칸 id와 데이터 이름의 짝
const CHART_FIELDS = {
  'sns-id': 'snsId',
  'intro-label': 'introLabel',
  'intro': 'intro',
  'note-label': 'noteLabel',
  'note': 'note',
  'prompt-label': 'promptLabel',
  'prompt': 'prompt',
};

// 드롭다운에 나오는 제목들. 여기에 한 줄 추가하면 목록에도 생겨요.
const TITLE_PRESETS = ['Agent Profile', 'Raider Profile', 'PERSONNEL FILE'];
const CUSTOM_TITLE = 'custom'; // '직접 입력' 항목의 값

// 저장된 제목이 목록에 있으면 그 항목을, 없으면 '직접 입력'을 골라둬요
function renderTitle() {
  const title = current().chart.title;
  const isPreset = TITLE_PRESETS.includes(title);
  $('#title-select').value = isPreset ? title : CUSTOM_TITLE;
  $('#title-custom').hidden = isPreset;
  $('#title-custom').value = isPreset ? '' : title;
}

// 미리보기만 다시 그려요. 입력칸은 안 건드려서 쓰던 커서가 그대로 있어요.
function renderChartPreview() {
  $('#chart-preview').replaceChildren(chartCard(current(), '#sns'));
}

function chartChanged() {
  renderChartPreview();
  scheduleSave();
}

// 이름/나이/직업 같은 항목 줄 만들기
function renderRows() {
  const rows = current().chart.rows;
  $('#row-list').replaceChildren(...rows.map((row, index) => {
    const label = el('input', { type: 'text', class: 'label-input', maxlength: 20, 'aria-label': '항목명' });
    const value = el('input', { type: 'text', maxlength: 200, 'aria-label': '내용' });
    label.value = row.label;
    value.value = row.value;
    label.addEventListener('input', () => { row.label = label.value; chartChanged(); });
    value.addEventListener('input', () => { row.value = value.value; chartChanged(); });
    const remove = el('button', {
      type: 'button', class: 'row-remove', 'aria-label': '항목 삭제',
      onclick: () => { rows.splice(index, 1); renderRows(); chartChanged(); }, // splice: 배열에서 index번째 1개 빼기
    }, '×');
    return el('div', { class: 'row' }, label, value, remove);
  }));
  $('#row-add').hidden = rows.length >= 30;
}

// 다른 캐릭터로 바뀌었을 때 입력칸까지 전부 새로 채워요
function renderChart() {
  const chart = current().chart;
  for (const [id, key] of Object.entries(CHART_FIELDS)) $('#' + id).value = chart[key];
  $('#photo-text').textContent = chart.photo ? '사진 바꾸기' : '내 기기에서 사진 선택';
  $('#photo-remove').hidden = !chart.photo;
  renderTitle();
  renderRows();
  renderChartPreview();
}

// 버튼과 입력칸에 할 일을 연결해요. 처음에 한 번만 실행돼요.
function setupChart() {
  $('#title-select').append(
    ...TITLE_PRESETS.map((title) => el('option', { value: title }, title)),
    el('option', { value: CUSTOM_TITLE }, '직접 입력'),
  );
  $('#title-select').addEventListener('change', (event) => {
    const custom = event.target.value === CUSTOM_TITLE;
    current().chart.title = custom ? '' : event.target.value;
    renderTitle();
    chartChanged();
    if (custom) $('#title-custom').focus(); // 바로 쓸 수 있게 커서를 옮겨줘요
  });
  $('#title-custom').addEventListener('input', (event) => {
    current().chart.title = event.target.value;
    chartChanged();
  });

  for (const [id, key] of Object.entries(CHART_FIELDS)) {
    $('#' + id).addEventListener('input', (event) => {
      current().chart[key] = event.target.value;
      chartChanged();
    });
  }
  $('#row-add').addEventListener('click', () => {
    current().chart.rows.push({ label: '새 항목', value: '' });
    renderRows();
    chartChanged();
  });
  onFile('#photo-input', async (file, character) => {
    character.chart.photo = await shrinkImage(file, 900);
    renderChart();
    scheduleSave();
  });
  $('#photo-remove').addEventListener('click', () => {
    current().chart.photo = '';
    renderChart();
    scheduleSave();
  });
  onFile('#sns-file', (file) => importFile(file, true));

  onSave('#chart-png', async () => {
    const character = current();
    download(await chartPng(character), 'castfile_' + safeFileName(nameOf(character)) + '.png');
  });
  onSave('#chart-html', () => saveHomepage(current(), 'chart'));
  onSave('#chart-json', () => saveCharacterFile(current()));
}
