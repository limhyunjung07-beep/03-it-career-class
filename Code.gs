/**
 * 꿈it(잇)다 진로상담실 — 기기 간 동기화 저장소 (Google Apps Script)
 *
 * 설치 방법
 * 1) https://script.google.com 에서 [새 프로젝트] → 이 코드를 모두 붙여넣기
 * 2) 아래 PASSWORD 를 나만 아는 비밀번호로 바꾸기
 * 3) [배포] → [새 배포] → 유형: 웹 앱
 *      - 다음 사용자 인증 정보로 실행: 나
 *      - 액세스 권한이 있는 사용자: 모든 사용자
 *    → [배포] → 권한 허용 → 나온 '웹 앱 URL'(…/exec) 복사
 * 4) 사이트 오른쪽 아래 ☁ 버튼 → 웹 앱 URL과 비밀번호 입력 (컴퓨터·휴대폰 각각 한 번)
 *
 * 저장 위치: 내 구글 드라이브의 '진로상담실 동기화' 폴더
 *   - sync-data.json : 일정·할 일·바로가기 등
 *   - 일정 관련 파일들
 */
const PASSWORD = '여기에-비밀번호';
const FOLDER_NAME = '진로상담실 동기화';
const DATA_FILE = 'sync-data.json';

function doGet(e) {
  if ((e.parameter.t || '') !== PASSWORD) return out_({ ok: false, err: 'password' });
  return out_({ ok: true, data: load_(), now: Date.now() });
}

function doPost(e) {
  let b;
  try { b = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, err: 'bad-json' }); }
  if ((b.t || '') !== PASSWORD) return out_({ ok: false, err: 'password' });

  if (b.op === 'push') {
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      const d = load_();
      Object.keys(b.items || {}).forEach(function (k) {
        const x = b.items[k];
        if (!d[k] || (x.ts || 0) >= (d[k].ts || 0)) d[k] = x;   // 더 나중에 고친 쪽이 이김
      });
      save_(d);
      return out_({ ok: true, data: d, now: Date.now() });
    } finally { lock.releaseLock(); }
  }

  if (b.op === 'upload') {
    const blob = Utilities.newBlob(Utilities.base64Decode(b.data), b.type || 'application/octet-stream', b.name || 'file');
    const f = folder_().createFile(blob);
    return out_({ ok: true, file: { id: f.getId(), name: f.getName(), size: f.getSize(), url: f.getUrl() } });
  }

  if (b.op === 'trash') {
    try { DriveApp.getFileById(b.id).setTrashed(true); } catch (err) {}
    return out_({ ok: true });
  }
  return out_({ ok: false, err: 'unknown-op' });
}

function folder_() {
  const it = DriveApp.getFoldersByName(FOLDER_NAME);
  return it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER_NAME);
}
function dataFile_() {
  const fo = folder_(), it = fo.getFilesByName(DATA_FILE);
  return it.hasNext() ? it.next() : fo.createFile(DATA_FILE, '{}', MimeType.PLAIN_TEXT);
}
function load_() {
  try { return JSON.parse(dataFile_().getBlob().getDataAsString('UTF-8') || '{}'); } catch (err) { return {}; }
}
function save_(d) { dataFile_().setContent(JSON.stringify(d)); }
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
