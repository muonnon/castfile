# castfile

캐릭터 차트와 캐릭터 SNS를 만들고 모아보는 사이트. HTML, CSS, JavaScript만 사용하고 서버가 없습니다.

## 열어보기

`index.html`을 더블클릭하면 바로 열립니다.

## GitHub Pages로 배포하기

1. GitHub에서 `castfile` 저장소를 Public으로 만듭니다.
2. 이 폴더에서 아래 명령을 실행합니다. `내아이디`는 본인 GitHub 아이디로 바꿉니다.

   ```
   git init -b main
   git add .
   git commit -m "castfile 첫 버전"
   git remote add origin https://github.com/내아이디/castfile.git
   git push -u origin main
   ```

3. 저장소의 Settings > Pages에서 Branch를 `main`, 폴더를 `/ (root)`로 고르고 저장합니다.
4. 잠시 뒤 `https://내아이디.github.io/castfile/`에서 열립니다.

## 캐릭터 페이지가 열리는 방식

이 저장소에는 프로그램만 있고 캐릭터는 없습니다. 각자의 캐릭터는 각자의 깃허브에 있고, 사이트가 그 파일을 읽어서 보여줍니다.

```
내아이디.github.io/castfile/#@acast
        ↓ acast의 깃허브에서 파일을 읽음
github.com/acast/castfile-page 저장소의 castfile.json
```

- `내아이디.github.io/castfile/acast`로 들어와도 `404.html`이 위 주소로 보내줍니다.
- 페이지를 지우고 싶으면 본인이 `castfile-page` 저장소를 지우면 됩니다.
- 자세한 순서는 사이트의 모아보기 > 페이지 설정에 있습니다.

## PC·폰 이어하기

전체 내용을 각자의 **비공개** 저장소 `castfile-save`에 저장하고 다른 기기에서 가져옵니다. 저장소가 공개 상태면 저장하지 않습니다.

## 파일 구성 (읽는 순서 추천)

| 순서 | 파일 | 하는 일 |
|---|---|---|
| 1 | `index.html` | 화면의 뼈대 |
| 2 | `js/chart.js` | 입력한 글이 차트에 바로 뜨는 부분 |
| 3 | `js/card.js` | 데이터로 차트와 SNS 카드 만들기 |
| 4 | `js/store.js` | 자동 저장 |
| 5 | `js/sns.js` | 글 추가, 수정, 삭제 |
| 6 | `js/folder.js` | 모아보기 |
| 7 | `js/page.js` | 남의 깃허브에서 캐릭터 페이지 읽어오기 |
| 8 | `js/publish.js` | 내 페이지 업데이트 (파일 받기, 자동 올리기) |
| 9 | `js/sync.js` | PC와 폰에서 이어서 편집하기 |
| 10 | `js/app.js` | 탭 전환과 시작 |
| 11 | `js/safe.js` | 불러온 데이터 검사 |
| 12 | `js/files.js` | 파일 저장과 불러오기 |
| 13 | `js/image.js` | 사진 줄이기, PNG 그리기 |

디자인은 `css/style.css`(사이트)와 `js/card-style.js`(차트, SNS 카드)에 있습니다.

## 알아둘 점

- 작업 내용은 지금 쓰는 브라우저 안에만 저장됩니다. 다른 기기로 옮기거나 방문 기록(사이트 데이터)을 지우기 전에는 모아보기의 **전체 백업**을 받아두세요.
- 브라우저 저장 공간은 보통 5MB 정도입니다. 사진은 자동으로 줄여서 저장하지만, 많이 넣으면 찰 수 있습니다.
- 작업 파일(.json)에는 사진과 글이 그대로 들어 있습니다. 공개하고 싶지 않은 캐릭터 파일은 저장소에 올리지 마세요.

## 라이선스

코드는 [MIT 라이선스](LICENSE)로 자유롭게 활용할 수 있습니다. 이 사이트로 만든 캐릭터의 글과 그림은 각 제작자의 것이며 여기에 포함되지 않습니다.
