// 맞혀봐 — 화면 3개(목록 · 풀기 · 결과)를 그리는 앱 본체.
'use strict';

const app = document.getElementById('app');

// 스토어 앱으로 열렸는지: 앱은 시작 주소에 ?app=android 를 붙여 연다 (한 번 보면 이 기기에 기억).
// 안드로이드 앱(TWA)은 첫 화면의 referrer가 android-app:// 으로도 온다.
const IN_APP = (() => {
  try {
    const params = new URLSearchParams(location.search);
    const p = params.get('app');
    if (p) {
      localStorage.setItem('in-app', p);
      params.delete('app');
      history.replaceState(null, '', location.pathname + (params.toString() ? `?${params}` : '') + location.hash);
    } else if (document.referrer.startsWith('android-app://')) localStorage.setItem('in-app', 'android');
    return !!localStorage.getItem('in-app');
  } catch {
    return false;
  }
})();
// 앱에서는 appHidden 퀴즈(실존 인물 사진 등)를 아예 목록에서 뺀다 → 주소로 들어와도 '없는 퀴즈'
if (IN_APP) for (let i = QUIZZES.length - 1; i >= 0; i--) if (QUIZZES[i].appHidden) QUIZZES.splice(i, 1);
// 앱(구글 플레이 등급)에서는 누드·폭력이 담긴 명화 같은 문제도 뺀다
if (IN_APP) for (const quiz of QUIZZES) if (quiz.questions) quiz.questions = quiz.questions.filter((q) => !q.appHidden);

const CATEGORIES = ['전체', ...new Set(QUIZZES.map((q) => q.category))];

/* ───────── 공통 도구 ───────── */

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const CHO = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];

// '일석이조' → 'ㅇㅅㅇㅈ'. 한글이 아닌 글자는 그대로 둔다.
function chosung(text) {
  return [...String(text)]
    .map((ch) => {
      const code = ch.charCodeAt(0) - 0xac00;
      return code >= 0 && code <= 11171 ? CHO[Math.floor(code / 588)] : ch;
    })
    .join('');
}

// 비교용으로 다듬기: 띄어쓰기·문장부호 제거, 영문 소문자.
const normalize = (s) =>
  String(s ?? '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^0-9a-z가-힣ㄱ-ㅎ]/g, '');

function editDistance(a, b) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return dp[a.length][b.length];
}

// 채점 결과: 'exact'(정답) · 'close'(오타 인정: 5글자 이상은 1글자, 12글자 이상은 2글자) · null(오답)
function judge(input, q) {
  const mine = normalize(input);
  if (!mine) return judgeTranslated(input, q);
  const answers = [q.answer, ...(q.alias || [])].map(normalize);
  if (answers.includes(mine)) return 'exact';
  if (q.exact) return judgeTranslated(input, q);
  if (answers.some((a) => a.length >= 5 && editDistance(a, mine) <= (a.length >= 12 ? 2 : 1))) return 'close';
  // 4글자 이상 한글 답은 한 글자를 빼거나 더한 것도 인정 (예: 동명성왕 → 동명왕). 글자를 바꾼 건 인정 안 함
  if (answers.some((a) => a.length >= 4 && /[가-힣]/.test(a) && Math.abs(a.length - mine.length) === 1 && editDistance(a, mine) === 1)) return 'close';
  return judgeTranslated(input, q);
}

// 번역해서 보는 외국인(translate.js): 구글이 번역해 둔 정답(화면에 안 보이는 .ans-tr 칸)과 같으면 정답
const normalizeAny = (s) =>
  String(s ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .trim()
    .replace(/^(the|a|an)\s+/, '')
    .replace(/[^\p{L}\p{N}]/gu, '');
function judgeTranslated(input, q) {
  const tr = [...app.querySelectorAll('.ans-tr > i')].map((el) => normalizeAny(el.textContent)).filter(Boolean);
  const mine = normalizeAny(input);
  if (!tr.length || !mine) return null;
  if (tr.includes(mine)) return 'exact';
  if (!q.exact && tr.some((a) => a.length >= 5 && editDistance(a, mine) <= (a.length >= 12 ? 2 : 1))) return 'close';
  return null;
}
function translatedAnswerHtml(q) {
  if (!window.QuizLang || QuizLang.current() === 'ko' || q.numeric) return '';
  return `<div class="ans-tr" aria-hidden="true">${[q.answer, ...(q.alias || [])].map((a) => `<i>${esc(a)}</i>`).join('')}</div>`;
}

function hintOf(q) {
  if (q.hint) return q.hint;
  if (q.by) return `${q.by}의 작품 · 초성: ${chosung(q.answer)}`;
  if (q.chosung) return `첫 글자는 '${[...q.answer][0]}'`;
  if (!/[가-힣]/.test(q.answer)) return `'${q.answer[0]}'(으)로 시작하는 ${q.answer.length}글자`;
  return `초성: ${chosung(q.answer)}`;
}

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// 기록 저장(이 기기에만). 사생활 보호 모드 등에서 막혀도 앱은 그대로 돌아가게.
const store = {
  get() {
    try { return JSON.parse(localStorage.getItem('quiz-stats') || '{}'); } catch { return {}; }
  },
  save(stats) {
    try { localStorage.setItem('quiz-stats', JSON.stringify(stats)); } catch { /* 무시 */ }
  },
};

let toastTimer;
function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2000);
}

const quizUrl = (id) => `${location.origin}${id.startsWith('u-') ? `/u/${id.slice(2)}` : `/q/${id}`}/`;

/* ───────── 참여 수 (익명 집계) ───────── */
// 퀴즈를 끝까지 풀면 퀴즈 id만 보낸다. 같은 기기에서 같은 퀴즈는 하루 한 번만 센다.

// 내 컴퓨터에서 시험하는 접속(localhost)은 참여 수에 세지 않음 (읽기만 함)
const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
const countOn = () => typeof CONFIG !== 'undefined' && !!CONFIG.COUNT_API;

const counts = {
  get() {
    try { return JSON.parse(localStorage.getItem('quiz-counts') || '{}').data || {}; } catch { return {}; }
  },
  save(data) {
    try { localStorage.setItem('quiz-counts', JSON.stringify({ at: Date.now(), data })); } catch { /* 무시 */ }
  },
  async refresh() {
    if (!countOn()) return null;
    try {
      const res = await fetch(`${CONFIG.COUNT_API}?action=counts`);
      const json = await res.json();
      if (json.ok) {
        this.save(json.counts);
        return json.counts;
      }
    } catch { /* 네트워크 실패 시 지난 값 사용 */ }
    return null;
  },
};

function reportPlay(quizId) {
  if (!countOn() || isLocal) return;
  const today = new Date().toISOString().slice(0, 10);
  let done = {};
  try { done = JSON.parse(localStorage.getItem('quiz-counted') || '{}'); } catch { /* 무시 */ }
  if (done[quizId] === today) return;
  done[quizId] = today;
  try { localStorage.setItem('quiz-counted', JSON.stringify(done)); } catch { /* 무시 */ }
  fetch(`${CONFIG.COUNT_API}?action=play&quiz=${encodeURIComponent(quizId)}`, { method: 'POST', body: '', keepalive: true }).catch(() => {});
  // 화면에도 바로 반영
  const c = counts.get();
  c[quizId] = (c[quizId] || 0) + 1;
  counts.save(c);
}

const fmtCount = (n) => (n >= 10000 ? `${(n / 10000).toFixed(n >= 100000 ? 0 : 1)}만` : n.toLocaleString('ko-KR'));

/* ───────── 광고 영역 ───────── */
// 애드센스 승인 전에는 자리 표시만, 승인 후 config.js에 코드를 넣으면 실제 광고.

const adsOn = () => typeof CONFIG !== 'undefined' && CONFIG.ADS && !!CONFIG.ADS.client;

/* ───────── 수파베이스 (상위 %) ───────── */
// 한 판이 끝나면 점수를 보내고, 그 점수가 상위 몇 %인지 받아 온다.
// 누가 풀었는지는 보내지 않는다 (퀴즈 id, 문제 수, 맞힌 개수뿐).
const sbOn = () => typeof CONFIG !== 'undefined' && !!CONFIG.SUPABASE?.url && !!CONFIG.SUPABASE?.key;

async function sbCall(fn, body) {
  if (!sbOn()) return null;
  const { url, key } = CONFIG.SUPABASE;
  try {
    const res = await fetch(`${url.replace(/\/$/, '')}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: key, Authorization: `Bearer ${key}` },
      body: JSON.stringify(body || {}),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null; // 서버가 막혀도 퀴즈는 그대로 돌아가야 한다
  }
}

// 오류 글까지 받아야 하는 곳(댓글 쓰기)에서 쓴다. { ok, data, error } 꼴로 돌려준다
async function sbTry(fn, body) {
  if (!sbOn()) return { ok: false, error: '지금은 댓글을 쓸 수 없어요' };
  const { url, key } = CONFIG.SUPABASE;
  try {
    const res = await fetch(`${url.replace(/\/$/, '')}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: key, Authorization: `Bearer ${key}` },
      body: JSON.stringify(body || {}),
    });
    const data = await res.json().catch(() => null);
    if (res.ok) return { ok: true, data };
    return { ok: false, error: data?.message || '잠시 뒤에 다시 해 주세요' };
  } catch {
    return { ok: false, error: '인터넷이 끊겼나 봐요' };
  }
}

const reportScore = (quizId, total, score) => sbCall('report_score', { p_quiz: quizId, p_total: total, p_score: score });

// 상위 %를 보여 주기 시작하는 판수. 이보다 적으면 숫자가 들쭉날쭉해서 안 보여 준다
const MIN_RANK_PLAYS = 20;

function adHtml(name) {
  const ads = typeof CONFIG !== 'undefined' ? CONFIG.ADS : null;
  if (!ads) return '';
  if (adsOn() && ads.slots[name]) {
    return `<div class="ad-slot"><span class="ad-label">광고</span><ins class="adsbygoogle" style="display:block" data-ad-client="${esc(ads.client)}" data-ad-slot="${esc(ads.slots[name])}" data-ad-format="auto" data-full-width-responsive="true"></ins></div>`;
  }
  return ads.placeholder ? `<div class="ad-slot ad-placeholder"><span>광고 영역</span></div>` : '';
}

function fillAds() {
  if (!adsOn()) return;
  if (!document.getElementById('adsense-js')) {
    const sc = document.createElement('script');
    sc.id = 'adsense-js';
    sc.async = true;
    sc.crossOrigin = 'anonymous';
    sc.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(CONFIG.ADS.client)}`;
    document.head.appendChild(sc);
  }
  document.querySelectorAll('ins.adsbygoogle:not([data-filled])').forEach((el) => {
    el.dataset.filled = '1';
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch { /* 무시 */ }
  });
}

/* ───────── 목록 화면 ───────── */

const home = { category: '전체', query: '', format: '' };

// 카테고리별 표지 바탕색 (사진 표지도 그림 표지와 같은 틀로 보이게)
const CAT_COLORS = {
  상식: ['#e3f0ff', '#b8d4ff'],
  지리: ['#dfe9ff', '#b9ccff'],
  음악: ['#ffe6f7', '#d9b8ff'],
  랭킹: ['#fff3c4', '#ffc46b'],
  언어: ['#efe7ff', '#c8b4ff'],
  재미: ['#fff6cf', '#ffd68f'],
  음식: ['#ffe3df', '#ffb4a2'],
  수학: ['#e8ebf3', '#c2cde2'],
  과학: ['#e6e3ff', '#b9b0f5'],
  역사: ['#f7ead9', '#e2c49f'],
  예술: ['#fff1d6', '#ffc98f'],
  동물: ['#d9fbea', '#9eefcf'],
  연예: ['#ffe2f1', '#ffb0d6'],
  탈것: ['#d8edff', '#9ccfff'],
  자연: ['#e3f7ec', '#a8e6c5'],
  '게임·만화': ['#e0f2ff', '#9fd4ff'],
};
const catBg = (cat) => {
  const [a, b] = CAT_COLORS[cat] || ['#ece9f7', '#cfc8ec'];
  return `background:linear-gradient(160deg,${a},${b})`;
};

// 표지 사진은 사이트에 둔 작은 사진(thumbs/, tools/make_thumbs.py로 만듦)을 먼저 쓰고, 없으면 원래 주소로
const thumbImg = (local, remote, cls) =>
  `<img${cls ? ` class="${cls}"` : ''} src="${esc(local)}" data-remote="${esc(remote)}" alt="" loading="lazy" decoding="async" onerror="if(this.dataset.remote&&this.src!==this.dataset.remote){this.src=this.dataset.remote}">`;

function coverHtml(quiz) {
  if (quiz.cover.flags) {
    return `<div class="flag-grid${quiz.cover.vs ? ' vs' : ''}" style="${catBg(quiz.category)}">${quiz.cover.flags
      .map((c) => thumbImg(`/thumbs/flag-${c}.webp`, FLAG(c)))
      .join(quiz.cover.vs ? '<span class="vs-mark">?</span>' : '')}</div>`;
  }
  const src = quiz.cover.image || '';
  if (src.startsWith('data:')) return `<img class="full" src="${esc(src)}" alt="" loading="lazy">`;
  return `<div class="framed" style="${catBg(quiz.category)}">${thumbImg(`/thumbs/${quiz.id}.webp`, src, 'inset')}</div>`;
}

function cardHtml(quiz, { rank, stats } = {}) {
  const s = stats?.[quiz.id];
  const pool = quiz.generate ? '매번 새 문제' : `${quiz.questions.length}문제`;
  return `
    <a class="card" href="/q/${esc(quiz.id)}/">
      <div class="cover">${coverHtml(quiz)}<span class="badge">${esc(quiz.category)}</span>${
        quiz.isNew ? '<span class="new-tag">NEW</span>' : ''
      }${rank ? `<span class="rank-no">${rank}</span>` : ''}</div>
      <div class="card-body">
        <h2 class="card-title">${esc(quiz.title)}</h2>
        <div class="card-meta">${pool}${s ? ` · 내 최고 <b>${s.best}/${s.total}</b>` : ''}</div>
      </div>
    </a>`;
}

// 오답 노트 카드: 눌렀을 때 틀린 문제만 나오도록 ?wrong=1 을 붙인다
function wrongCardHtml(quiz, n) {
  return `
    <a class="card" href="/q/${esc(quiz.id)}/?wrong=1">
      <div class="cover">${coverHtml(quiz)}<span class="badge wrong-badge">✕ ${n}</span></div>
      <div class="card-body">
        <h2 class="card-title">${esc(quiz.title)}</h2>
        <div class="card-meta">못 맞힌 <b>${n}문제</b> 다시 풀기</div>
      </div>
    </a>`;
}

// 오답 노트 섹션: 틀린 문제가 하나도 없으면 아예 안 보여 준다
function renderWrongSection() {
  const sec = app.querySelector('[data-sec="wrong"]');
  if (!sec) return;
  const all = wrong.all();
  const list = Object.keys(all)
    .map((id) => ({ quiz: QUIZZES.find((q) => q.id === id), n: all[id].length }))
    .filter((x) => x.quiz && x.n > 0)
    .sort((a, b) => b.n - a.n);
  const total = list.reduce((n, x) => n + x.n, 0);
  if (!list.length) {
    sec.hidden = true;
    sec.innerHTML = '';
    return;
  }
  sec.hidden = false;
  sec.innerHTML = `
    <div class="sec-head"><h2 class="sec-title">✏️ 내 오답 노트</h2><span class="sec-more as-text">못 맞힌 ${total}문제</span></div>
    <p class="sec-note">틀린 문제만 다시 나와요. 맞히면 노트에서 지워집니다.</p>
    <div class="row" data-row="wrong">${list.slice(0, 8).map((x) => wrongCardHtml(x.quiz, x.n)).join('')}</div>`;
}

// 날짜마다 바뀌는 '오늘의 퀴즈' (같은 날엔 누구에게나 같은 퀴즈)
function todaysQuiz() {
  const day = new Date().toISOString().slice(0, 10);
  let h = 0;
  for (const ch of day) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const pool = QUIZZES.filter((q) => !q.noAds && !q.quiet); // quiet: 참여가 거의 없어 홈 앞자리에서 뺀 퀴즈
  return pool[h % pool.length];
}

function popularQuizzes(plays, n) {
  const order = new Map(QUIZZES.map((quiz, i) => [quiz.id, i]));
  return [...QUIZZES].sort((a, b) => (plays[b.id] || 0) - (plays[a.id] || 0) || order.get(a.id) - order.get(b.id)).slice(0, n);
}

const SITE_FOOT = `
    <footer class="site-foot">
      <a href="/guide/">읽을거리</a> · <a href="/fortune/">오늘의 운세</a> · <a href="/study/">공부하기</a> · <a href="/about.html">소개</a> · <a href="/terms.html">이용약관</a> · <a href="/privacy.html">개인정보 처리방침</a> · <a href="/credits.html">사진 출처</a> · <a href="mailto:tminews@naver.com">문의</a> · <a href="#" class="notranslate" translate="no" data-lang-open>🌐 Language</a>
    </footer>`;

// 홈: 오늘의 퀴즈 · 인기 퀴즈 · 새로 나온 퀴즈 · 인기 게임 · 새로 나온 게임
function renderHome() {
  document.title = '맞혀봐';
  app.innerHTML = `
    <section class="hero">
      <h1>보고, 떠올리고,<br>직접 써서 맞혀 보세요</h1>
      <p>보기 없는 주관식 퀴즈 · 뽑기 게임 · 랭킹</p>
    </section>
    <section class="home-sec" data-sec="today"></section>
    <section class="home-sec" data-sec="wrong" hidden></section>
    <section class="home-sec">
      <div class="sec-head"><h2 class="sec-title">🎲 바로 하는 게임</h2><a class="sec-more" href="/games/">전체 ${GAMES.length}개 ›</a></div>
      <div class="game-grid" data-row="popular-games"></div>
    </section>
    <a class="make-strip" href="/make/">
      <b>✏️ 내 퀴즈 만들기</b>
      <span>문제와 정답만 적으면 끝. 주소로 친구한테 보내 보세요</span>
      <em data-role="madecount"></em>
    </a>
    <section class="home-sec">
      <div class="sec-head"><h2 class="sec-title">🔥 인기 퀴즈</h2><a class="sec-more" href="/quizzes/">전체 ${QUIZZES.length}개 ›</a></div>
      <div class="row" data-row="popular"></div>
    </section>
    <section class="home-sec">
      <div class="sec-head"><h2 class="sec-title">✨ 새로 나온 퀴즈</h2><a class="sec-more" href="/quizzes/">전체 보기 ›</a></div>
      <div class="row" data-row="new"></div>
    </section>
    <section class="home-sec">
      <div class="sec-head"><h2 class="sec-title">🔮 오늘의 운세</h2><a class="sec-more" href="/fortune/">전체 보기 ›</a></div>
      <div class="ft-big three">
        <a class="ft-big-card" href="/fortune/"><b>🐾 띠별 운세</b><span>오늘 내 띠의 총운·금전·애정</span></a>
        <a class="ft-big-card saju" href="/saju/"><b>🀄 사주팔자</b><span>생년월일시로 보는 내 사주</span></a>
        <a class="ft-big-card tarot" href="/tarot/"><b>🃏 타로</b><span>카드 한 장으로 보는 오늘</span></a>
        <a class="ft-big-card lotto" href="/lotto/"><b>🎱 로또 번호</b><span>번호 뽑고 당첨 확률 분석</span></a>
      </div>
    </section>
    <section class="home-sec">
      <div class="sec-head"><h2 class="sec-title">🏆 2·3위를 보고 1위 맞히기</h2><a class="sec-more" href="/rankings/">전체 보기 ›</a></div>
      <div class="rank-grid" data-row="rankings"></div>
    </section>
    <section class="about home-about">
      <h2>맞혀봐는 어떤 곳인가요?</h2>
      <p>맞혀봐는 사진·초성·설명·멜로디를 보고 <b>정답을 직접 써서</b> 맞히는 주관식 퀴즈 사이트예요. 보기 중에 고르는 객관식이 아니라서 정말 알고 있어야 맞힐 수 있고, 띄어쓰기나 가벼운 오타는 정답으로 인정해 줘요.</p>
      <p>일반 상식·생활 과학부터 국기·수도·세계 명소, 사자성어·속담·맞춤법, 영화 줄거리·노래 제목·멜로디, 동물·꽃·우주 사진까지 50가지가 넘는 주제에 수천 개의 문제가 있어요. 퀴즈마다 안 본 문제부터 나오고, 끝까지 풀면 맞힌 개수와 시간이 기록돼요.</p>
      <p>모임에서 바로 쓸 수 있는 구슬 추첨·사다리 타기·돌림판·라이어 게임 같은 뽑기·파티 게임과, 2·3위를 보고 1위를 맞히는 랭킹 퀴즈도 있어요. 회원가입 없이 무료로 쓸 수 있어요.</p>
      <p>퀴즈 전에 미리 훑어보고 싶다면 <a href="/guide/">읽을거리</a>와 <a href="/study/">공부하기</a>에서 사자성어·맞춤법·속담·세계 수도·원소 기호 등을 표로 정리해 둔 페이지를 보세요.</p>
    </section>
    ${adHtml('homeBottom')}
    ${SITE_FOOT}
  `;
  renderSections();
  fillAds();
  counts.refresh().then((fresh) => {
    if (fresh && app.querySelector('[data-row="popular"]') && !play) renderSections();
  });
  // 만든 퀴즈가 몇 개인지 띠에 적어 준다 (못 받아오면 그냥 빈칸)
  sbCall('list_user_quizzes', { p_sort: 'new', p_limit: 1, p_offset: 0 }).then((r) => {
    const el = app.querySelector('[data-role="madecount"]');
    if (el && r && r.total) el.textContent = `${r.total.toLocaleString('ko-KR')}개`;
  });
}

// 퀴즈 탭: 전체 퀴즈 (검색 + 분류)
// 퀴즈 탭: 첫 화면은 형식(초성·이미지·문제·소리) 고르기 + 전체 검색, 형식에 들어가면 분류 태그로 거르기
function renderQuizList(fmt) {
  const format = QUIZ_FORMATS.find((f) => f.id === fmt);
  if (fmt && !format) {
    nav('/quizzes/');
    return;
  }
  if (home.format !== (fmt || '')) {
    home.format = fmt || '';
    home.category = '전체';
  }
  document.title = format ? `${format.title} · 맞혀봐` : '퀴즈 · 맞혀봐';
  const cats = ['전체', ...new Set(QUIZZES.filter((q) => !format || q.format === format.id).map((q) => q.category))];
  if (!cats.includes(home.category)) home.category = '전체';
  app.innerHTML = format
    ? `
    <div class="play-head">
      <a class="icon-btn" href="/quizzes/" aria-label="퀴즈 형식 고르기로">←</a>
      <h1 class="page-title">${format.emoji} ${esc(format.title)}</h1>
    </div>
    <p class="fmt-desc">${esc(format.desc)}</p>
    <p class="fmt-about">${esc(format.about)}</p>
    <section class="home-sec" id="all">
      <div class="chips" role="group" aria-label="분류">
        ${cats.map((c) => `<button class="chip" data-cat="${esc(c)}" aria-pressed="${c === home.category}">${esc(c)}</button>`).join('')}
      </div>
      <div class="grid"></div>
    </section>
    ${adHtml('homeBottom')}
    ${SITE_FOOT}`
    : `
    <section class="hero">
      <h1>퀴즈</h1>
      <p>어떤 방식으로 풀어 볼까요?</p>
    </section>
    <input class="search" type="search" placeholder="퀴즈 찾기 (예: 국기, 상식, 노래)" value="${esc(home.query)}" aria-label="퀴즈 찾기">
    <div class="fmt-grid">
      ${QUIZ_FORMATS.map((f) => {
        const list = QUIZZES.filter((q) => q.format === f.id);
        if (!list.length) return '';
        return `<a class="fmt-card" href="/quizzes/${f.id}/">
          <span class="fmt-emoji" aria-hidden="true">${f.emoji}</span>
          <span class="fmt-text"><b>${esc(f.title)}</b><small>${esc(f.desc)}</small></span>
          <span class="fmt-covers" aria-hidden="true">${list.slice(0, 3).map((q) => `<span class="cover">${coverHtml(q).replace(/ loading="lazy"/g, '')}</span>`).join('')}</span>
          <span class="fmt-count">${list.length}개 ›</span>
        </a>`;
      }).join('')}
    </div>
    <section class="home-sec" id="all">
      <div class="sec-head"><h2 class="sec-title">🔥 전체 퀴즈 <small>인기순</small></h2></div>
      <div class="chips" role="group" aria-label="분류">
        ${cats.map((c) => `<button class="chip" data-cat="${esc(c)}" aria-pressed="${c === home.category}">${esc(c)}</button>`).join('')}
      </div>
      <div class="grid"></div>
    </section>
    ${adHtml('homeBottom')}
    ${SITE_FOOT}`;

  const search = app.querySelector('.search');
  if (search)
    search.addEventListener('input', (e) => {
      home.query = e.target.value;
      renderGrid();
    });
  app.querySelectorAll('.chip').forEach((btn) =>
    btn.addEventListener('click', () => {
      home.category = btn.dataset.cat;
      app.querySelectorAll('.chip').forEach((b) => b.setAttribute('aria-pressed', b === btn));
      renderGrid();
    })
  );
  renderGrid();
  fillAds();
  counts.refresh().then((fresh) => {
    if (fresh && app.querySelector('.grid') && !play) renderGrid();
  });
}

function renderSections() {
  renderWrongSection();
  const stats = store.get();
  const plays = counts.get();
  const t = todaysQuiz();
  const today = app.querySelector('[data-sec="today"]');
  if (today && t) {
    today.innerHTML = `
      <a class="today-card" href="/q/${esc(t.id)}/">
        <div class="cover">${coverHtml(t)}</div>
        <div class="today-body">
          <span class="today-tag">오늘의 퀴즈</span>
          <h2>${esc(t.title)}</h2>
          <p>${esc(t.desc)}</p>
          <span class="btn today-btn">바로 풀기</span>
        </div>
      </a>`;
  }
  const pop = app.querySelector('[data-row="popular"]');
  if (pop) pop.innerHTML = popularQuizzes(plays, 8).map((q, i) => cardHtml(q, { rank: i + 1, stats, plays })).join('');
  const fresh = app.querySelector('[data-row="new"]');
  if (fresh) {
    const list = (typeof NEW_QUIZZES !== 'undefined' ? NEW_QUIZZES : []).map((id) => QUIZZES.find((q) => q.id === id)).filter(Boolean);
    fresh.innerHTML = list.slice(0, 8).map((q) => cardHtml(q, { stats, plays })).join('');
  }
  const rk = app.querySelector('[data-row="rankings"]');
  if (rk) rk.innerHTML = todaysRankings(4).map(rankCardHtml).join('');
  const popG = app.querySelector('[data-row="popular-games"]');
  if (popG) popG.innerHTML = popularGames(plays, 5).map((g, i) => gameCardHtml(g, { rank: i + 1, plays })).join('');
}

function renderGrid() {
  const stats = store.get();
  const q = normalize(home.query);
  const plays = counts.get();
  // 참여 많은 순 (같으면 원래 순서)
  const order = new Map(QUIZZES.map((quiz, i) => [quiz.id, i]));
  const list = QUIZZES.filter(
    (quiz) =>
      (!home.format || quiz.format === home.format) &&
      (home.category === '전체' || quiz.category === home.category) &&
      (!q || normalize(quiz.title + quiz.desc + quiz.category).includes(q))
  ).sort((a, b) => (plays[b.id] || 0) - (plays[a.id] || 0) || order.get(a.id) - order.get(b.id));
  const grid = app.querySelector('.grid');
  if (!list.length) {
    grid.innerHTML = '';
    if (!app.querySelector('.empty')) grid.insertAdjacentHTML('afterend', '<p class="empty">찾는 퀴즈가 없어요</p>');
    return;
  }
  app.querySelector('.empty')?.remove();
  grid.innerHTML = list
    .map((quiz, idx) => cardHtml(quiz, { stats, plays }) + (idx === 5 && list.length > 6 ? `<div class="ad-row">${adHtml('homeFeed')}</div>` : ''))
    .join('');
  fillAds();
}

/* ───────── 문제 고르기: 안 본 문제 먼저 ───────── */
// 이 기기에서 이미 나온 문제(정답 기준)를 기억해 두고, 안 본 문제부터 낸다.
// 전부 한 번씩 보면 기억을 비우고 처음부터 다시 섞는다.

const qKey = (q) => normalize(q.answer) + '|' + normalize(q.text || q.big || '');

const seen = {
  all() {
    try { return JSON.parse(localStorage.getItem('quiz-seen') || '{}'); } catch { return {}; }
  },
  get(id) {
    return new Set(this.all()[id] || []);
  },
  set(id, set) {
    const all = this.all();
    all[id] = [...set];
    try { localStorage.setItem('quiz-seen', JSON.stringify(all)); } catch { /* 무시 */ }
  },
  add(id, q) {
    const s = this.get(id);
    s.add(qKey(q));
    this.set(id, s);
  },
};

/* ───────── 오답 노트 ───────── */
// 틀린 문제(넘어간 것도 포함)를 이 기기에 모아 두고, 다시 맞히면 지운다.
// 문제마다 붙은 번호가 없어서 seen과 같은 qKey(정답 + 문제 글)를 열쇠로 쓴다.
// 그때그때 문제를 만들어 내는 퀴즈(generate)는 같은 문제가 다시 안 나오므로 넣지 않는다.
const wrong = {
  all() {
    try { return JSON.parse(localStorage.getItem('quiz-wrong') || '{}'); } catch { return {}; }
  },
  save(all) {
    try { localStorage.setItem('quiz-wrong', JSON.stringify(all)); } catch { /* 무시 */ }
  },
  get(id) {
    return this.all()[id] || [];
  },
  total() {
    return Object.values(this.all()).reduce((n, list) => n + list.length, 0);
  },
  mark(id, q, ok) {
    const all = this.all();
    const key = qKey(q);
    const list = (all[id] || []).filter((k) => k !== key);
    if (!ok) list.push(key);
    if (list.length) all[id] = list;
    else delete all[id];
    this.save(all);
  },
};

/* ───────── 한 판 설정 (문제 수·제한 시간) ───────── */
// 퀴즈마다 문제가 100개쯤 있는데 한 판에 10문제만 내보내고 있었다.
// 몇 문제 풀지, 한 문제에 몇 초를 줄지 사람이 고르게 한다. 고른 값은 이 기기에 남는다.
const PLAY_COUNTS = [10, 20, 30, 50];
const PLAY_TIMERS = [0, 3, 5, 10, 30];

const playOpts = {
  get() {
    try {
      const o = JSON.parse(localStorage.getItem('quiz-opts') || '{}');
      const count = PLAY_COUNTS.includes(Number(o.count)) || Number(o.count) > 0 ? Number(o.count) : 10;
      const timer = PLAY_TIMERS.includes(Number(o.timer)) ? Number(o.timer) : 0;
      return { count, timer };
    } catch {
      return { count: 10, timer: 0 };
    }
  },
  save(o) {
    try { localStorage.setItem('quiz-opts', JSON.stringify(o)); } catch { /* 무시 */ }
  },
};

// 이 퀴즈에서 낼 수 있는 문제 수 (그때그때 만드는 퀴즈는 얼마든지 만들 수 있음)
function poolSize(quiz) {
  return quiz.generate ? 0 : quiz.questions.length;
}

// 고를 수 있는 문제 수 단추 목록. 문제가 모자라면 그 수는 빼고, 끝에 '전체'를 더한다
function countChoices(quiz) {
  const pool = poolSize(quiz);
  if (!pool) return PLAY_COUNTS.slice();
  const list = PLAY_COUNTS.filter((n) => n < pool);
  list.push(pool);
  return list;
}

function pickFresh(quiz, want) {
  const n = Math.min(want || quiz.perPlay, quiz.questions.length);
  let used = seen.get(quiz.id);
  let fresh = quiz.questions.filter((q) => !used.has(qKey(q)));
  if (fresh.length === 0) {
    // 한 바퀴 다 돌았으면 처음부터
    used = new Set();
    seen.set(quiz.id, used);
    fresh = quiz.questions;
  }
  const picked = shuffle(fresh).slice(0, n);
  if (picked.length < n) {
    // 안 본 문제가 모자라면 본 문제 중에서 채움
    const rest = shuffle(quiz.questions.filter((q) => !picked.includes(q)));
    picked.push(...rest.slice(0, n - picked.length));
  }
  return picked;
}

/* ───────── 풀기 화면 ───────── */

let play = null;
let autoNextTimer;

// 오답 노트: 틀린 채로 남아 있는 문제만 골라 한 판을 만든다
function pickWrong(quiz, want) {
  const keys = new Set(wrong.get(quiz.id));
  return shuffle(quiz.questions.filter((q) => keys.has(qKey(q)))).slice(0, want || quiz.perPlay);
}

/* ───────── 댓글 ───────── */
// 로그인 없이 이름과 내용만 받는다. 욕설·연락처·링크는 서버(supabase/comments.sql)에서 막고,
// 신고가 세 번 쌓이면 자동으로 가려진다. 쓴 이름은 이 기기에 기억해 둔다.

const nickStore = {
  get() {
    try { return localStorage.getItem('quiz-nick') || ''; } catch { return ''; }
  },
  save(v) {
    try { localStorage.setItem('quiz-nick', v); } catch { /* 무시 */ }
  },
};

// 같은 기기에서 같은 댓글을 여러 번 신고하지 못하게
const reported = {
  all() {
    try { return JSON.parse(localStorage.getItem('quiz-reported') || '[]'); } catch { return []; }
  },
  has(id) { return this.all().includes(id); },
  add(id) {
    const list = this.all();
    if (!list.includes(id)) list.push(id);
    try { localStorage.setItem('quiz-reported', JSON.stringify(list.slice(-200))); } catch { /* 무시 */ }
  },
};

function whenText(iso) {
  const t = new Date(iso);
  if (Number.isNaN(t.getTime())) return '';
  const min = Math.floor((Date.now() - t.getTime()) / 60000);
  if (min < 1) return '방금';
  if (min < 60) return `${min}분 전`;
  if (min < 24 * 60) return `${Math.floor(min / 60)}시간 전`;
  return `${t.getMonth() + 1}월 ${t.getDate()}일`;
}

function commentHtml(c) {
  const mine = reported.has(c.id);
  return `
    <li class="cmt" data-id="${c.id}">
      <div class="cmt-head">
        <b>${esc(c.nickname)}</b>
        <span>${esc(whenText(c.created_at))}</span>
        <button type="button" class="cmt-report" data-act="report"${mine ? ' disabled' : ''}>${mine ? '신고함' : '신고'}</button>
      </div>
      <p class="cmt-body-text">${esc(c.body)}</p>
    </li>`;
}

function commentsHtml() {
  return `
    <section class="comments" data-role="comments">
      <h2 class="sec-title">💬 댓글 <span data-role="ccount"></span></h2>
      <div class="cmt-form">
        <div class="cmt-row">
          <input class="cmt-nick" type="text" maxlength="12" placeholder="이름" aria-label="이름"
                 autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(nickStore.get())}">
          <button type="button" class="btn" data-act="post">쓰기</button>
        </div>
        <textarea class="cmt-body" maxlength="300" rows="2" aria-label="댓글 내용"
                  placeholder="이 퀴즈 어땠나요?"></textarea>
        <p class="cmt-guide">이름·학교·전화번호처럼 나를 알아볼 수 있는 건 적지 마세요. 욕설과 링크는 올라가지 않아요.</p>
        <p class="cmt-err" data-role="cerr" hidden></p>
      </div>
      <ul class="cmt-list" data-role="clist"><li class="cmt-empty">댓글을 불러오는 중…</li></ul>
      <button type="button" class="btn ghost block cmt-more" data-act="more" hidden>더 보기</button>
    </section>`;
}

// 댓글 묶음을 움직이게 한다 (목록 받아오기, 쓰기, 신고, 더 보기)
function wireComments(quizId) {
  const sec = app.querySelector('[data-role="comments"]');
  if (!sec) return;
  const list = sec.querySelector('[data-role="clist"]');
  const countEl = sec.querySelector('[data-role="ccount"]');
  const errEl = sec.querySelector('[data-role="cerr"]');
  const moreBtn = sec.querySelector('[data-act="more"]');
  const nickEl = sec.querySelector('.cmt-nick');
  const bodyEl = sec.querySelector('.cmt-body');
  let oldest = null;
  let shown = 0;

  const showErr = (msg) => {
    errEl.hidden = !msg;
    errEl.textContent = msg || '';
  };

  const paint = (items, append) => {
    const html = items.map(commentHtml).join('');
    if (append) list.insertAdjacentHTML('beforeend', html);
    else list.innerHTML = html || '<li class="cmt-empty">아직 댓글이 없어요. 첫 댓글을 남겨 보세요!</li>';
    if (items.length) oldest = items[items.length - 1].id;
    shown += items.length;
  };

  const load = async (append) => {
    const r = await sbTry('list_comments', { p_quiz: quizId, p_limit: 20, p_before: append ? oldest : null });
    if (!r.ok) {
      list.innerHTML = '<li class="cmt-empty">댓글을 불러오지 못했어요</li>';
      return;
    }
    const total = r.data?.total || 0;
    countEl.textContent = total ? `(${total.toLocaleString('ko-KR')})` : '';
    paint(r.data?.items || [], append);
    moreBtn.hidden = shown >= total;
  };

  sec.querySelector('[data-act="post"]').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const nick = nickEl.value.trim();
    const body = bodyEl.value.trim();
    if (!nick) { showErr('이름을 써 주세요'); nickEl.focus(); return; }
    if (body.length < 2) { showErr('댓글은 2자 이상 써 주세요'); bodyEl.focus(); return; }
    btn.disabled = true;
    showErr('');
    const r = await sbTry('post_comment', { p_quiz: quizId, p_nick: nick, p_body: body });
    btn.disabled = false;
    if (!r.ok) { showErr(r.error); return; }
    nickStore.save(nick);
    bodyEl.value = '';
    oldest = null;
    shown = 0;
    await load(false);
    toast('댓글을 올렸어요');
  });

  list.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-act="report"]');
    if (!btn || btn.disabled) return;
    const li = btn.closest('.cmt');
    const id = Number(li?.dataset.id);
    if (!id || !confirm('이 댓글을 신고할까요? 여러 명이 신고하면 가려집니다.')) return;
    btn.disabled = true;
    btn.textContent = '신고함';
    reported.add(id);
    const r = await sbTry('report_comment', { p_id: id });
    if (r.ok && r.data?.hidden) li.remove();
    toast('신고했어요');
  });

  moreBtn.addEventListener('click', () => load(true));
  load(false);
}

// 만점 최단 기록 가운데 가장 많이 푼 판의 기록 한 줄 (기록이 없으면 빈 글)
function bestTimeLine(mine) {
  const times = mine.times || (mine.bestTime && mine.total ? { [mine.total]: mine.bestTime } : {});
  const totals = Object.keys(times).map(Number).filter((t) => times[t]).sort((a, b) => b - a);
  return totals.length ? ` · ${totals[0]}문제 만점 ${formatTime(times[totals[0]])}` : '';
}

// 시작 화면: 문제 수와 제한 시간을 고르고 나서 풀기 시작한다 (/q/<퀴즈>/)
// 시작 화면에 접어 둔 설정을 한 줄로 요약
function optSummary(countText, timerText) {
  return `${countText} · ${timerText === '없음' ? '시간 제한 없음' : `한 문제 ${timerText}`}`;
}

function renderStart(id) {
  const quiz = QUIZZES.find((q) => q.id === id);
  if (!quiz) {
    nav('/');
    return;
  }
  play = null;
  document.title = `${quiz.title} · 맞혀봐`;

  const pool = poolSize(quiz);
  const choices = countChoices(quiz);
  const o = playOpts.get();
  // 저장해 둔 값이 이 퀴즈에서 쓸 수 없는 수면 가장 가까운 수로 맞춘다
  let count = choices.includes(o.count) ? o.count : choices.reduce((a, b) => (Math.abs(b - o.count) < Math.abs(a - o.count) ? b : a), choices[0]);
  let timer = o.timer;

  const stats = store.get();
  const mine = stats[quiz.id];
  const left = quiz.generate ? 0 : wrong.get(quiz.id).length;
  const countLabel = (v) => (pool && v === pool ? `전체 ${v}문제` : `${v}문제`);
  const timerLabel = (v) => (v === 0 ? '없음' : `${v}초`);

  app.innerHTML = `
    <div class="play-head">
      <button class="icon-btn" data-act="home" aria-label="목록으로">←</button>
      <span class="counter">${esc(quiz.title)}</span>
    </div>
    <section class="start-card">
      <h1 class="start-title">${esc(quiz.title)}</h1>
      <p class="start-desc">${esc(quiz.desc)}</p>

      <button class="btn block big" data-act="go">시작하기</button>

      <button type="button" class="opt-toggle" data-act="opts" aria-expanded="false">
        <span data-role="optsum">${esc(optSummary(countLabel(count), timerLabel(timer)))}</span>
        <em>바꾸기</em>
      </button>
      <div class="opt-panel" data-role="optpanel" hidden>
        <div class="opt-group">
          <span class="opt-label">몇 문제 풀까요?</span>
          <div class="opt-row" data-opt="count">
            ${choices.map((v) => `<button type="button" class="opt-chip${v === count ? ' on' : ''}" data-v="${v}">${esc(countLabel(v))}</button>`).join('')}
          </div>
          <p class="opt-note">${quiz.generate ? '풀 때마다 문제가 새로 만들어져요.' : `들어 있는 문제 ${pool}개 가운데 골라서 나와요.`}</p>
        </div>
        <div class="opt-group">
          <span class="opt-label">한 문제에 걸리는 시간</span>
          <div class="opt-row" data-opt="timer">
            ${PLAY_TIMERS.map((v) => `<button type="button" class="opt-chip${v === timer ? ' on' : ''}" data-v="${v}">${esc(timerLabel(v))}</button>`).join('')}
          </div>
          <p class="opt-note">시간이 지나면 넘어가요. 처음이면 '없음'으로 풀어 보세요.</p>
        </div>
      </div>

      ${left ? `<button class="btn block ghost" data-act="wrong">✏️ 못 맞힌 ${left}문제만 풀기</button>` : ''}
      ${mine ? `<p class="start-mine">내 최고 기록 ${mine.best} / ${mine.total}${bestTimeLine(mine)}</p>` : ''}
    </section>
    ${quiz.userMade ? userQuizBarHtml(quiz) : ''}
    ${quiz.userMade && new URLSearchParams(location.search).get('new') === '1' ? justMadeHtml(quiz) : ''}
    ${quiz.noAds ? '' : adHtml('start')}
    ${quiz.userMade ? '' : quizAboutHtml(quiz, QUIZZES)}
    ${sbOn() ? commentsHtml() : ''}
  `;

  // 단추를 누르면 그 줄에서만 켜진 표시를 옮기고 값을 저장한다
  app.querySelectorAll('.opt-row').forEach((row) => {
    row.addEventListener('click', (e) => {
      const btn = e.target.closest('.opt-chip');
      if (!btn) return;
      row.querySelectorAll('.opt-chip').forEach((b) => b.classList.toggle('on', b === btn));
      const v = Number(btn.dataset.v);
      if (row.dataset.opt === 'count') count = v;
      else timer = v;
      playOpts.save({ count, timer });
      const sum = app.querySelector('[data-role="optsum"]');
      if (sum) sum.textContent = optSummary(countLabel(count), timerLabel(timer));
    });
  });

  // 설정은 접어 둔다. 바꾸고 싶은 사람만 펼쳐 보게
  const optBtn = app.querySelector('[data-act="opts"]');
  const optPanel = app.querySelector('[data-role="optpanel"]');
  optBtn?.addEventListener('click', () => {
    const open = optPanel.hidden;
    optPanel.hidden = !open;
    optBtn.setAttribute('aria-expanded', String(open));
    optBtn.querySelector('em').textContent = open ? '접기' : '바꾸기';
  });
  app.querySelector('[data-act="go"]').addEventListener('click', () => startQuiz(quiz.id, { count, timer }));
  app.querySelector('[data-act="wrong"]')?.addEventListener('click', () => startQuiz(quiz.id, { wrongOnly: true, timer }));
  app.querySelector('[data-act="home"]').addEventListener('click', () => nav(quiz.userMade ? '/made/' : quiz.format ? `/quizzes/${quiz.format}/` : '/quizzes/'));
  if (quiz.userMade) {
    wireUserQuizBar(quiz);
    const box = app.querySelector('.umade-link');
    box?.querySelector('[data-act="ucopy"]').addEventListener('click', (e) => {
      const input = box.querySelector('input');
      input.select();
      navigator.clipboard?.writeText(input.value).catch(() => { try { document.execCommand('copy'); } catch { /* 무시 */ } });
      e.target.textContent = '복사됨!';
      setTimeout(() => { e.target.textContent = '복사'; }, 1500);
    });
  }
  wireComments(quiz.id);
  fillAds();
  window.scrollTo(0, 0);
}

function startQuiz(id, opts = {}) {
  const quiz = QUIZZES.find((q) => q.id === id);
  if (!quiz) {
    nav('/');
    return;
  }
  const wrongOnly = !!opts.wrongOnly && !quiz.generate && wrong.get(quiz.id).length > 0;
  const saved = playOpts.get();
  // 오답 노트는 틀린 문제를 다 내보내므로 문제 수를 따로 안 고른다
  const want = wrongOnly ? wrong.get(quiz.id).length : Math.min(opts.count || saved.count, poolSize(quiz) || 999);
  const timer = PLAY_TIMERS.includes(Number(opts.timer)) ? Number(opts.timer) : saved.timer;
  const picked = wrongOnly ? pickWrong(quiz, want) : quiz.generate ? quiz.generate(want) : pickFresh(quiz, want);
  play = {
    quiz,
    wrongOnly,
    timer,
    count: want,
    items: picked.map((q) => ({ q: quiz.exact ? { ...q, exact: true } : q, input: '', result: null, hinted: false, passed: false })),
    idx: 0,
    phase: 'ask',
    feedbackAt: 0,
    startedAt: Date.now(),
  };
  document.title = `${quiz.title} · 맞혀봐`;
  renderQuestion();
}

// 멜로디 문제: 'C4 D4:0.5 R:1' 처럼 음이름+옥타브(:박자, 기본 1박), R은 쉼표. 사이트에서 직접 연주 (음원 파일 없음)
const NOTE_IDX = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function noteFreq(n) {
  const m = n.match(/^([A-G])([#b]?)(\d)$/);
  if (!m) return 0;
  const semi = NOTE_IDX[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (m[3] - 4) * 12 - 9;
  return 440 * Math.pow(2, semi / 12);
}
let melodyStop = null;
function stopMelody() {
  if (melodyStop) melodyStop();
  melodyStop = null;
}
function playMelody(spec, bpm, btn) {
  stopMelody();
  gameAudio.unlock();
  const c = gameAudio.ctx;
  if (!c) return;
  const beat = 60 / (bpm || 110);
  let t = c.currentTime + 0.08;
  const start = t;
  const oscs = [];
  for (const tok of spec.trim().split(/\s+/)) {
    const [n, d = '1'] = tok.split(':');
    const dur = parseFloat(d) * beat;
    const f = n === 'R' ? 0 : noteFreq(n);
    if (f) {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'triangle';
      o.frequency.value = f;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.3, t + 0.02);
      g.gain.setValueAtTime(0.3, t + dur * 0.75);
      g.gain.linearRampToValueAtTime(0, t + dur * 0.97);
      o.connect(g).connect(c.destination);
      o.start(t);
      o.stop(t + dur);
      oscs.push(o);
    }
    t += dur;
  }
  btn?.classList.add('playing');
  const timer = setTimeout(stopMelody, (t - start) * 1000 + 150);
  melodyStop = () => {
    clearTimeout(timer);
    oscs.forEach((o) => { try { o.stop(); } catch { /* 이미 끝남 */ } });
    btn?.classList.remove('playing');
  };
}

function mediaHtml(q) {
  if (q.melody) return `<div class="qmedia melody"><button class="melody-btn" data-act="melody" type="button"><span class="melody-ico" aria-hidden="true">▶</span> 멜로디 듣기</button><div class="melody-eq" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div></div>`;
  if (q.image) {
    const drawn = q.image.startsWith('data:') ? ' class="drawn"' : '';
    return `<div class="qmedia photo"><img${drawn} src="${esc(q.image)}" alt="문제 사진" onerror="this.replaceWith(Object.assign(document.createElement('span'),{textContent:'사진을 불러오지 못했어요',className:'qhint'}))"></div>`;
  }
  const big = q.chosung ? chosung(q.answer) : q.big;
  if (big) return `<div class="qmedia"><span class="qbig${q.chosung ? ' notranslate' : ''}">${esc(big)}</span></div>`;
  return '';
}

// 남은 시간 세기. 0이 되면 '모르겠어요'와 같게 처리하고 넘어간다
let tickTimer;
function stopTick() {
  clearInterval(tickTimer);
  tickTimer = null;
}
function startTick() {
  stopTick();
  const el = app.querySelector('[data-role="timer"]');
  if (!play || !play.timer || !el) return;
  const until = Date.now() + play.timer * 1000;
  const paint = () => {
    if (!play || play.phase !== 'ask') return stopTick();
    const leftMs = Math.max(0, until - Date.now());
    el.textContent = `${Math.ceil(leftMs / 1000)}초`;
    el.classList.toggle('urgent', leftMs <= 3000);
    if (leftMs > 0) return;
    stopTick();
    const item = play.items[play.idx];
    item.passed = true;
    item.timeout = true;
    showFeedback(null);
  };
  paint();
  tickTimer = setInterval(paint, 100);
}

function renderQuestion() {
  clearTimeout(autoNextTimer);
  stopTick();
  stopMelody();
  const { quiz, items, idx } = play;
  const item = items[idx];
  const q = item.q;
  const total = items.length;

  app.innerHTML = `
    <div class="play-head">
      <button class="icon-btn" data-act="quit" aria-label="그만하기">✕</button>
      <div class="progress" aria-hidden="true"><span style="width:${(idx / total) * 100}%"></span></div>
      <span class="counter">${play.wrongOnly ? '✏️ ' : ''}${idx + 1} / ${total}</span>
      ${play.timer ? '<span class="timer" data-role="timer" aria-live="off"></span>' : ''}
    </div>
    ${play.wrongOnly ? '<p class="wrong-mode">오답 노트 — 전에 못 맞힌 문제예요</p>' : ''}
    <div class="qcard">
      ${
        mediaHtml(q)
          ? `${mediaHtml(q)}<p class="qtext">${esc(q.text || '정답은?')}</p>`
          : `<div class="qmedia lead"><p class="qlead">${esc(q.text || '정답은?')}</p></div><p class="qtext sub">${esc(q.ask || '정답은?')}</p>`
      }
      ${quiz.guide ? `<p class="qguide">${esc(quiz.guide)}</p>` : ''}
      <p class="qhint" data-role="hint"></p>
      <div class="answer-form">
        <input class="answer-input" type="text" placeholder="정답 입력" autocomplete="off" autocapitalize="off"
               autocorrect="off" spellcheck="false" enterkeyhint="done" aria-label="정답 입력"
               ${q.numeric ? 'inputmode="numeric"' : ''}>
        <button class="btn" data-act="submit">확인</button>
      </div>
      <div data-role="after">
        <div class="sub-actions">
          <button class="link-btn" data-act="hint">힌트 보기</button>
          <button class="link-btn" data-act="pass">모르겠어요</button>
        </div>
      </div>
      ${q.credit || quiz.credit ? `<p class="credit">${esc(q.credit || quiz.credit)}</p>` : ''}
      ${translatedAnswerHtml(q)}
    </div>
  `;

  // 다음 문제 사진 미리 받아두기
  const next = items[idx + 1]?.q;
  if (next?.image) new Image().src = next.image;

  const input = app.querySelector('.answer-input');
  // 휴대폰: 첫 문제에서는 키보드를 바로 띄우지 않음 (문제가 가려지지 않게). 한 번 입력을 시작하면 다음 문제부터는 키보드 유지
  const touch = matchMedia('(pointer: coarse)').matches;
  input.addEventListener('focus', () => {
    play.typing = true;
    if (touch) setTimeout(() => app.querySelector('.qcard')?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 300);
  });
  if (!touch || play.typing) input.focus();

  const melodyBtn = app.querySelector('[data-act="melody"]');
  if (melodyBtn) {
    melodyBtn.addEventListener('click', () => {
      playMelody(q.melody, q.bpm, melodyBtn);
      input.focus();
    });
    // 소리가 이미 켜진 상태(앞 문제에서 한 번 눌렀음)면 자동으로 들려줌
    if (gameAudio.ctx?.state === 'running') playMelody(q.melody, q.bpm, melodyBtn);
  }

  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;
    e.preventDefault();
    if (play.phase === 'ask') submit();
    else if (Date.now() - play.feedbackAt > 250) goNext();
  });

  app.querySelector('[data-act="submit"]').addEventListener('click', () => {
    if (play.phase === 'ask') submit();
  });
  app.querySelector('[data-act="hint"]').addEventListener('click', (e) => {
    item.hinted = true;
    app.querySelector('[data-role="hint"]').textContent = hintOf(q);
    e.currentTarget.disabled = true;
    input.focus();
  });
  app.querySelector('[data-act="pass"]').addEventListener('click', () => {
    item.passed = true;
    showFeedback(null);
  });
  app.querySelector('[data-act="quit"]').addEventListener('click', () => {
    if (play.idx === 0 || confirm('퀴즈를 그만할까요? 지금까지 푼 기록은 남지 않아요.')) {
      stopTick();
      nav(`/q/${play.quiz.id}/`);
    }
  });

  startTick();
}

function submit() {
  const input = app.querySelector('.answer-input');
  if (!normalize(input.value)) {
    input.classList.remove('shake');
    void input.offsetWidth; // 애니메이션 다시 시작
    input.classList.add('shake');
    input.focus();
    return;
  }
  const item = play.items[play.idx];
  item.input = input.value.trim();
  showFeedback(judge(item.input, item.q));
}

function showFeedback(result) {
  const item = play.items[play.idx];
  item.result = result;
  if (!play.quiz.generate) {
    seen.add(play.quiz.id, item.q);
    wrong.mark(play.quiz.id, item.q, !!result);
  }
  play.phase = 'feedback';
  play.feedbackAt = Date.now();
  stopTick();

  const input = app.querySelector('.answer-input');
  input.readOnly = true;
  app.querySelector('[data-act="submit"]').disabled = true;

  const last = play.idx === play.items.length - 1;
  const good = !!result;
  sfx(good ? 'ok' : 'bad');
  const msg = good
    ? result === 'close' ? '정답! (비슷하게 써도 인정)' : '정답!'
    : item.timeout ? '시간 초과! 정답은' : item.passed ? '정답은' : '아쉬워요, 정답은';

  app.querySelector('[data-role="after"]').innerHTML = `
    <div class="feedback ${good ? 'good' : 'bad'}">
      <span class="mark">${good ? '○' : '✕'}</span>
      <div>
        <div class="msg">${esc(msg)}${good && result !== 'close' ? '' : ` <span>${esc(item.q.answer)}</span>`}</div>
        ${!good && item.input ? `<div class="sub">내 답: ${esc(item.input)}</div>` : ''}
      </div>
    </div>
    <div class="next-wrap">
      <button class="btn block" data-act="next">${last ? '결과 보기' : '다음 문제'}</button>
    </div>
  `;
  app.querySelector('.progress > span').style.width = `${((play.idx + 1) / play.items.length) * 100}%`;
  app.querySelector('[data-act="next"]').addEventListener('click', goNext);
  input.focus(); // 휴대폰 키보드가 내려가지 않게 입력칸에 그대로 둔다 (엔터로 다음 문제)

  // 맞히면 잠깐 보여주고 자동으로 넘어감
  if (good) autoNextTimer = setTimeout(goNext, 900);
}

function goNext() {
  clearTimeout(autoNextTimer);
  if (!play || play.phase !== 'feedback') return;
  if (play.idx < play.items.length - 1) {
    play.idx += 1;
    play.phase = 'ask';
    renderQuestion();
  } else {
    renderResult();
  }
}

/* ───────── 결과 화면 ───────── */

function gradeOf(ratio) {
  if (ratio === 1) return '만점이에요! 🎉';
  if (ratio >= 0.8) return '거의 다 맞혔어요!';
  if (ratio >= 0.5) return '괜찮아요, 한 번 더 해볼까요?';
  return '다시 도전해 봐요!';
}

function renderResult() {
  stopTick();
  const { quiz, items } = play;
  const again = { count: play.count, timer: play.timer }; // '다시 풀기'는 방금 쓴 설정 그대로
  const total = items.length;
  const score = items.filter((i) => i.result).length;
  const timeMs = Date.now() - play.startedAt;

  const stats = store.get();
  const prev = stats[quiz.id];
  // 한 판 문제 수를 고르게 되면서 10문제 만점과 50문제 20개를 그냥 견줄 수 없게 됐다.
  // 그래서 최고 기록은 정답률로 견주고, 같으면 더 많이 푼 쪽을 높게 본다.
  const prevRatio = prev && prev.total ? prev.best / prev.total : -1;
  const ratio = score / total;
  const isBest = !prev || ratio > prevRatio || (ratio === prevRatio && total > prev.total);
  const perfect = score === total;
  sfx(score * 2 >= total ? 'win' : 'lose');
  // 만점 최단 시간도 문제 수마다 따로 센다. 예전 기록(bestTime)은 그 판의 문제 수 칸에 옮겨 둔다
  const times = { ...(prev?.times || (prev?.bestTime && prev?.total ? { [prev.total]: prev.bestTime } : {})) };
  const prevTime = times[total];
  const newTimeRecord = perfect && (!prevTime || timeMs < prevTime);
  if (newTimeRecord) times[total] = timeMs;
  stats[quiz.id] = {
    plays: (prev?.plays || 0) + 1,
    best: isBest ? score : prev.best,
    total: isBest ? total : prev.total,
    times,
  };
  store.save(stats);
  reportPlay(quiz.id);
  // 이 퀴즈에서 아직 못 맞힌 문제 수 (방금 판 결과까지 반영된 값)
  const wrongLeft = wrong.get(quiz.id).length;
  const timeLine = perfect
    ? `<div class="clear-time">
        <span>전부 맞히는 데 걸린 시간</span>
        <b>${formatTime(timeMs)}</b>
        <small class="${newTimeRecord && prevTime ? 'new' : ''}">${
          !prevTime ? `${total}문제 첫 만점 기록이에요!` : newTimeRecord ? `${total}문제 최단 기록 갱신! (이전 ${formatTime(prevTime)})` : `${total}문제 내 최단 기록 ${formatTime(prevTime)}`
        }</small>
      </div>`
    : `<p class="best">걸린 시간 ${formatTime(timeMs)}${prevTime ? ` · ${total}문제 만점 최단 ${formatTime(prevTime)}` : ''}</p>`;

  app.innerHTML = `
    <div class="play-head">
      <button class="icon-btn" data-act="home" aria-label="목록으로">←</button>
      <span class="counter">${play.wrongOnly ? '✏️ 오답 노트 · ' : ''}${esc(quiz.title)}</span>
    </div>
    <section class="result-top">
      <p class="result-title">내 점수</p>
      <p class="score">${score}<small> / ${total}</small></p>
      <p class="grade">${esc(gradeOf(score / total))}</p>
      <p class="best ${isBest && prev ? 'new' : ''}">${
        !prev ? '첫 기록이에요' : isBest ? `최고 기록 갱신! (이전 ${prev.best} / ${prev.total})` : `내 최고 기록 ${prev.best} / ${prev.total}`
      }</p>
      ${timeLine}
      ${sbOn() ? '<p class="rank-line" data-role="rank" hidden></p>' : ''}
      <p class="result-setting">${total}문제${play.timer ? ` · 한 문제 ${play.timer}초` : ''}${play.wrongOnly ? ' · 오답 노트' : ''}</p>
    </section>
    <div class="result-actions">
      ${wrongLeft ? `<button class="btn" data-act="wrong">✏️ 틀린 ${wrongLeft}문제 다시 풀기</button>` : ''}
      <button class="btn${wrongLeft ? ' ghost' : ''}" data-act="retry">다시 풀기</button>
      <button class="btn ghost" data-act="again">문제 수·시간 바꾸기</button>
      <button class="btn ghost" data-act="share">친구에게 공유</button>
      <button class="btn ghost" data-act="home">다른 퀴즈</button>
    </div>
    ${quiz.noAds ? '' : adHtml('result')}
    <h3 class="section-title">문제 다시 보기</h3>
    <ul class="review">
      ${items
        .map(({ q, input, result }) => {
          const thumb = q.image
            ? `<img src="${esc(q.image)}" alt="">`
            : esc(q.chosung ? chosung(q.answer) : (q.big || (q.melody ? '🎵' : 'Q')));
          return `
          <li>
            <span class="thumb">${thumb}</span>
            <div class="info">
              <div class="q">${esc(q.text || '정답은?')}</div>
              <div class="a">${esc(q.answer)}</div>
              ${!result ? `<div class="mine">${input ? `내 답: ${esc(input)}` : '넘어감'}</div>` : ''}
            </div>
            <span class="ok ${result ? 'good' : 'bad'}">${result ? '○' : '✕'}</span>
          </li>`;
        })
        .join('')}
    </ul>
  `;

  app.querySelector('[data-act="retry"]').addEventListener('click', () => startQuiz(quiz.id, again));
  app.querySelector('[data-act="again"]').addEventListener('click', () => nav(`/q/${quiz.id}/`));
  app.querySelector('[data-act="wrong"]')?.addEventListener('click', () => startQuiz(quiz.id, { wrongOnly: true }));
  app.querySelectorAll('[data-act="home"]').forEach((b) =>
    b.addEventListener('click', () => {
      play = null;
      nav(quiz.format ? `/quizzes/${quiz.format}/` : '/quizzes/');
    })
  );
  app.querySelector('[data-act="share"]').addEventListener('click', () => share(quiz, score, total, play?.rank));
  fillAds();
  window.scrollTo(0, 0);

  // 상위 %는 서버에서 받아 와서 나중에 채운다 (못 받아도 화면은 그대로)
  if (sbOn()) {
    const mine = play;
    reportScore(quiz.id, total, score).then((r) => {
      if (!r || play !== mine) return; // 그 사이 다른 화면으로 갔으면 그만둔다
      const el = app.querySelector('[data-role="rank"]');
      if (!el) return;
      play.rank = r.plays >= MIN_RANK_PLAYS ? r.percent : 0;
      el.hidden = false;
      const n = r.plays.toLocaleString('ko-KR');
      // 기록이 몇 판 안 되면 '상위 몇 %'가 말이 안 된다 (2판뿐인데 만점이 상위 50%가 되는 식).
      // 그래서 어느 정도 쌓이기 전에는 판수만 보여 준다.
      el.innerHTML = r.plays >= MIN_RANK_PLAYS
        ? `상위 <b>${r.percent}%</b> <span>· 지금까지 ${n}판</span>`
        : r.plays > 1
          ? `<span>이 설정으로 ${n}판째예요. 여럿이 풀면 상위 %가 나와요</span>`
          : '<span>이 설정으로 푼 첫 번째 사람이에요!</span>';
    });
  }
}

function share(quiz, score, total, rank) {
  const text = `'${quiz.title}' ${total}문제 중 ${score}개 맞혔어요!${rank ? ` (상위 ${rank}%)` : ''} 너도 해볼래?`;
  shareBox(app.querySelector('.result-actions'), text, quizUrl(quiz.id));
}

// 공유: 링크를 만들어 버튼 아래에 보여 주고 바로 복사한다.
// (맥 사파리 공유 창에는 '링크 복사'가 없어서 공유 창부터 띄우지 않음. 휴대폰은 '다른 앱으로 보내기'로 카톡 등)
async function copyText(str) {
  try {
    await navigator.clipboard.writeText(str);
    return true;
  } catch {
    return false;
  }
}
/* ───────── 카카오톡 공유 ───────── */
// CONFIG.KAKAO.key (카카오 개발자 사이트 > 내 애플리케이션 > 앱 키 > JavaScript 키) 가 있을 때만 버튼이 나온다.
// 도메인을 등록한 곳에서만 쓸 수 있는 공개용 키라 사이트 코드에 들어가도 된다.
// SDK는 버튼을 누른 순간 한 번만 받아 온다 (모든 페이지에서 미리 받지 않음). 받은 파일이 바뀌면 integrity 가 막는다.
const KAKAO_SDK = 'https://t1.kakaocdn.net/kakao_js_sdk/2.8.5/kakao.min.js';
const KAKAO_SDK_HASH = 'sha384-v6JKY3z4FUkWq21oZDHZe74YvuPk/WUrVLrDHTBojHXClOSa3iXy7sCXPY1jkFbj';
let kakaoPending = null;
const kakaoKey = () => (typeof CONFIG !== 'undefined' && CONFIG.KAKAO && CONFIG.KAKAO.key) || '';

function kakaoReady() {
  if (!kakaoKey()) return Promise.resolve(null);
  if (window.Kakao?.isInitialized?.()) return Promise.resolve(window.Kakao);
  if (kakaoPending) return kakaoPending;
  kakaoPending = new Promise((done) => {
    const s = document.createElement('script');
    s.src = KAKAO_SDK;
    s.integrity = KAKAO_SDK_HASH;
    s.crossOrigin = 'anonymous';
    s.onload = () => {
      try {
        if (!window.Kakao.isInitialized()) window.Kakao.init(kakaoKey());
        done(window.Kakao);
      } catch {
        done(null);
      }
    };
    s.onerror = () => {
      kakaoPending = null; // 한 번 실패해도 다시 눌러 볼 수 있게
      done(null);
    };
    document.head.appendChild(s);
  });
  return kakaoPending;
}

// 공유 카드에 쓸 미리보기 그림. tools/build_pages.js 의 og/ 그림 규칙과 같게 둔다
function shareImage(url) {
  const p = new URL(url, location.origin).pathname;
  const pick = (name) => `${location.origin}/og/${name}.jpg`;
  let m;
  if ((m = p.match(/^\/q\/([^/]+)\//))) return pick(m[1]);
  if ((m = p.match(/^\/game\/([^/]+)\//))) return pick('game-' + m[1]);
  if ((m = p.match(/^\/ranking\/([a-z]+)-\d+/))) return pick('rank-' + m[1]);
  if (p.startsWith('/games')) return pick('games');
  return pick('home');
}

async function sendKakao(text, url) {
  const K = await kakaoReady();
  if (!K) return toast('카카오톡 공유를 쓸 수 없어요. 링크를 복사해서 보내세요');
  try {
    K.Share.sendDefault({
      objectType: 'feed',
      content: {
        title: text,
        description: '맞혀봐 · 설치도 가입도 없이 바로 열려요',
        imageUrl: shareImage(url),
        link: { mobileWebUrl: url, webUrl: url },
      },
      buttons: [{ title: '나도 해보기', link: { mobileWebUrl: url, webUrl: url } }],
    });
  } catch {
    toast('카카오톡 창을 열지 못했어요. 링크를 복사해서 보내세요');
  }
}

function shareBox(host, text, url) {
  if (host.nextElementSibling?.classList.contains('share-box')) host.nextElementSibling.remove();
  const box = document.createElement('div');
  box.className = 'share-box';
  box.innerHTML = `
    <p class="share-msg">${esc(text)}</p>
    <input class="share-url" readonly value="${esc(url)}" aria-label="공유 링크">
    <div class="share-btns">
      ${kakaoKey() ? '<button class="btn kakao" data-act="kakao">카카오톡으로 보내기</button>' : ''}
      <button class="btn${kakaoKey() ? ' ghost' : ''}" data-act="copy">📋 링크 복사</button>
      ${navigator.share ? '<button class="btn ghost" data-act="send">다른 앱으로 보내기</button>' : ''}
    </div>`;
  host.after(box);
  const input = box.querySelector('.share-url');
  input.addEventListener('focus', () => input.select());
  const copy = async () => {
    if (await copyText(`${text}\n${url}`)) return toast('글과 링크를 복사했어요. 붙여 넣어 보내세요');
    // 클립보드 권한이 막힌 브라우저: 링크 칸을 골라서 옛 방식으로 복사
    input.focus();
    input.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { /* 무시 */ }
    toast(ok ? '링크를 복사했어요. 붙여 넣어 보내세요' : '링크를 골라 뒀어요. 복사해서 보내세요');
  };
  box.querySelector('[data-act="copy"]').addEventListener('click', copy);
  box.querySelector('[data-act="send"]')?.addEventListener('click', () => navigator.share({ title: '맞혀봐', text, url }).catch(() => {}));
  box.querySelector('[data-act="kakao"]')?.addEventListener('click', () => sendKakao(text, url));
  if (!kakaoKey()) copy(); // 카톡 버튼이 있으면 무엇으로 보낼지 직접 고르게 둔다
  box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

/* ───────── 공통 표시 ───────── */

function formatTime(ms) {
  const s = ms / 1000;
  return s < 60 ? `${s.toFixed(1)}초` : `${Math.floor(s / 60)}분 ${Math.round(s % 60)}초`;
}

/* ───────── 내가 만든 퀴즈 ───────── */
// 로그인은 없다. 퀴즈를 만들면 '관리 열쇠'(무작위 글자)를 받아 이 기기에 적어 두고,
// 지울 때 그 열쇠를 서버에 보낸다. 서버는 열쇠를 sha256으로 바꿔서만 갖고 있다.
// 자세한 이유는 supabase/user_quiz.sql 맨 위에.

const MAKE_MIN = 3;
const MAKE_MAX = 20;

// 이 기기에서 만든 퀴즈 (코드 + 관리 열쇠)
const mine = {
  all() {
    try {
      const v = JSON.parse(localStorage.getItem('quiz-mine') || '[]');
      return Array.isArray(v) ? v : [];
    } catch { return []; }
  },
  add(rec) {
    const list = mine.all().filter((m) => m.code !== rec.code);
    list.unshift(rec);
    try { localStorage.setItem('quiz-mine', JSON.stringify(list.slice(0, 50))); } catch { /* 무시 */ }
  },
  drop(code) {
    try { localStorage.setItem('quiz-mine', JSON.stringify(mine.all().filter((m) => m.code !== code))); } catch { /* 무시 */ }
  },
  key(code) { return mine.all().find((m) => m.code === code)?.key || ''; },
};

function newEditKey() {
  const abc = 'abcdefghijkmnpqrstuvwxyz23456789';
  const buf = new Uint32Array(20);
  (crypto || window.crypto).getRandomValues(buf);
  return [...buf].map((n) => abc[n % abc.length]).join('');
}

// 만든 퀴즈를 사이트가 아는 퀴즈 모양으로 바꿔 QUIZZES 에 끼워 넣는다.
// 이렇게 해 두면 푸는 화면·기록·오답 노트·댓글·상위 %가 그대로 다 돌아간다.
function adoptUserQuiz(data) {
  const id = `u-${data.code}`;
  const quiz = {
    id,
    title: data.title,
    desc: data.intro || `${data.nickname} 님이 만든 퀴즈`,
    category: '만든 퀴즈',
    perPlay: Math.min(10, data.items.length),
    userMade: true,
    maker: data.nickname,
    code: data.code,
    plays: data.plays,
    questions: data.items.map((q) => ({
      text: q.ask,
      answer: q.answer,
      alias: Array.isArray(q.alts) && q.alts.length ? q.alts : undefined,
      hint: q.hint || undefined,
    })),
  };
  const at = QUIZZES.findIndex((q) => q.id === id);
  if (at >= 0) QUIZZES[at] = quiz;
  else QUIZZES.push(quiz);
  return quiz;
}

/* ── 만들기 화면 ── */

function makeRowHtml(i) {
  return `
    <li class="mk-row" data-i="${i}">
      <div class="mk-row-head"><b>${i + 1}번</b><button type="button" class="link-btn" data-act="del">빼기</button></div>
      <input class="mk-ask" type="text" maxlength="120" placeholder="문제 (예: 우리 반에서 키가 제일 큰 사람은?)" aria-label="${i + 1}번 문제">
      <input class="mk-ans" type="text" maxlength="30" placeholder="정답" aria-label="${i + 1}번 정답">
      <details class="mk-more">
        <summary>다른 정답 · 힌트 넣기</summary>
        <input class="mk-alt" type="text" maxlength="180" placeholder="같이 맞다고 볼 답 (쉼표로 나눠서, 5개까지)" aria-label="${i + 1}번 다른 정답">
        <input class="mk-hint" type="text" maxlength="40" placeholder="힌트 (안 쓰면 초성이 힌트로 나가요)" aria-label="${i + 1}번 힌트">
      </details>
    </li>`;
}

function renderMake() {
  play = null;
  document.title = '퀴즈 만들기 · 맞혀봐';
  const my = mine.all();

  app.innerHTML = `
    <div class="play-head">
      <a class="icon-btn" href="/made/" aria-label="만든 퀴즈 목록으로">←</a>
      <h1 class="page-title">✏️ 퀴즈 만들기</h1>
    </div>
    <p class="mk-lead">문제와 정답만 쓰면 바로 퀴즈가 돼요. 주소가 하나 나오니까 친구들한테 보내 보세요.</p>

    <section class="mk-card">
      <label class="mk-label" for="mk-title">제목</label>
      <input id="mk-title" class="mk-title" type="text" maxlength="30" placeholder="예: 우리 반만 아는 퀴즈">
      <label class="mk-label" for="mk-intro">한 줄 설명 <small>(안 써도 돼요)</small></label>
      <input id="mk-intro" class="mk-intro" type="text" maxlength="60" placeholder="예: 3반 친구들만 맞힐 수 있음">
      <label class="mk-label" for="mk-nick">내 이름</label>
      <input id="mk-nick" class="mk-nick" type="text" maxlength="12" placeholder="보여질 이름" value="${esc(nickStore.get())}">
    </section>

    <section class="mk-card">
      <div class="mk-head"><h2>문제</h2><span class="mk-count" data-role="n"></span></div>
      <ul class="mk-list" data-role="rows"></ul>
      <button type="button" class="btn block ghost" data-act="add">+ 문제 더하기</button>
    </section>

    <p class="mk-warn">이름·학교·전화번호처럼 누군지 알 수 있는 건 적지 마세요. 욕설과 링크는 올라가지 않아요. 만든 퀴즈는 누구나 볼 수 있어요.</p>
    <p class="mk-err" data-role="mkerr" role="alert"></p>
    <button class="btn block big" data-act="save">퀴즈 만들기</button>

    ${my.length ? `
    <section class="mk-card">
      <h2 class="mk-mine-title">이 기기에서 만든 퀴즈</h2>
      <ul class="mk-mine">
        ${my.map((m) => `<li><a href="/u/${esc(m.code)}/">${esc(m.title)}</a><button type="button" class="link-btn danger" data-del="${esc(m.code)}">지우기</button></li>`).join('')}
      </ul>
    </section>` : ''}
    ${SITE_FOOT}
  `;

  const rows = app.querySelector('[data-role="rows"]');
  const nEl = app.querySelector('[data-role="n"]');
  const err = app.querySelector('[data-role="mkerr"]');

  const paint = () => {
    [...rows.children].forEach((li, i) => {
      li.dataset.i = i;
      li.querySelector('.mk-row-head b').textContent = `${i + 1}번`;
      li.querySelector('[data-act="del"]').hidden = rows.children.length <= MAKE_MIN;
    });
    nEl.textContent = `${rows.children.length} / ${MAKE_MAX}개`;
    app.querySelector('[data-act="add"]').disabled = rows.children.length >= MAKE_MAX;
  };
  const addRow = () => {
    if (rows.children.length >= MAKE_MAX) return;
    rows.insertAdjacentHTML('beforeend', makeRowHtml(rows.children.length));
    paint();
  };
  for (let i = 0; i < MAKE_MIN; i++) addRow();

  app.querySelector('[data-act="add"]').addEventListener('click', () => {
    addRow();
    rows.lastElementChild.querySelector('.mk-ask').focus();
  });
  rows.addEventListener('click', (e) => {
    if (!e.target.closest('[data-act="del"]')) return;
    if (rows.children.length <= MAKE_MIN) return;
    e.target.closest('.mk-row').remove();
    paint();
  });

  app.querySelectorAll('[data-del]').forEach((b) => {
    b.addEventListener('click', async () => {
      const code = b.dataset.del;
      if (!confirm('이 퀴즈를 지울까요? 되돌릴 수 없어요.')) return;
      b.disabled = true;
      const r = await sbTry('delete_user_quiz', { p_code: code, p_key: mine.key(code) });
      if (!r.ok) {
        b.disabled = false;
        alert(r.error);
        return;
      }
      mine.drop(code);
      renderMake();
    });
  });

  const save = app.querySelector('[data-act="save"]');
  save.addEventListener('click', async () => {
    err.textContent = '';
    const title = app.querySelector('.mk-title').value.trim();
    const intro = app.querySelector('.mk-intro').value.trim();
    const nick = app.querySelector('.mk-nick').value.trim();
    if (title.length < 2) return void (err.textContent = '제목을 두 글자 넘게 적어 주세요');
    if (!nick) return void (err.textContent = '이름을 적어 주세요');

    const items = [];
    for (const li of rows.children) {
      const ask = li.querySelector('.mk-ask').value.trim();
      const answer = li.querySelector('.mk-ans').value.trim();
      const n = Number(li.dataset.i) + 1;
      if (ask.length < 2) return void (err.textContent = `${n}번 문제를 적어 주세요`);
      if (!answer) return void (err.textContent = `${n}번 정답을 적어 주세요`);
      items.push({
        ask,
        answer,
        alts: li.querySelector('.mk-alt').value.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 5),
        hint: li.querySelector('.mk-hint').value.trim(),
      });
    }
    if (items.length < MAKE_MIN) return void (err.textContent = `문제를 ${MAKE_MIN}개 넘게 넣어 주세요`);

    save.disabled = true;
    save.textContent = '만드는 중…';
    const key = newEditKey();
    const r = await sbTry('create_user_quiz', { p_title: title, p_intro: intro, p_nick: nick, p_key: key, p_items: items });
    save.disabled = false;
    save.textContent = '퀴즈 만들기';
    if (!r.ok) {
      err.textContent = r.error;
      err.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    nickStore.save(nick);
    mine.add({ code: r.data.code, title, key, at: Date.now() });
    nav(`/u/${r.data.code}/?new=1`);
  });

  fillAds();
  window.scrollTo(0, 0);
}

/* ── 만든 퀴즈 목록 ── */

const madeState = { sort: 'new' };

function madeCardHtml(q) {
  return `
    <a class="made-card" href="/u/${esc(q.code)}/">
      <b class="made-title">${esc(q.title)}</b>
      ${q.intro ? `<span class="made-intro">${esc(q.intro)}</span>` : ''}
      <span class="made-meta">${esc(q.nickname)} · ${q.n}문제 · ${q.plays.toLocaleString('ko-KR')}번 풀었어요</span>
    </a>`;
}

async function renderMade() {
  play = null;
  document.title = '친구가 만든 퀴즈 · 맞혀봐';
  app.innerHTML = `
    <section class="hero">
      <h1>만든 퀴즈</h1>
      <p>누구나 문제를 내고, 누구나 풀 수 있어요</p>
    </section>
    <a class="btn block big" href="/make/">✏️ 내 퀴즈 만들기</a>
    <div class="chips" role="group" aria-label="정렬">
      <button class="chip" data-sort="new" aria-pressed="${madeState.sort === 'new'}">최신순</button>
      <button class="chip" data-sort="hot" aria-pressed="${madeState.sort === 'hot'}">많이 푼 순</button>
    </div>
    <div class="made-grid" data-role="made"><p class="made-empty">불러오는 중…</p></div>
    ${adHtml('homeBottom')}
    ${SITE_FOOT}
  `;

  const box = app.querySelector('[data-role="made"]');
  app.querySelectorAll('[data-sort]').forEach((b) => {
    b.addEventListener('click', () => {
      madeState.sort = b.dataset.sort;
      renderMade();
    });
  });

  const r = await sbCall('list_user_quizzes', { p_sort: madeState.sort, p_limit: 30, p_offset: 0 });
  if (!app.querySelector('[data-role="made"]')) return;
  if (!r) {
    box.innerHTML = '<p class="made-empty">지금은 목록을 불러올 수 없어요</p>';
  } else if (!r.items.length) {
    box.innerHTML = '<p class="made-empty">아직 만든 퀴즈가 없어요. 첫 퀴즈를 만들어 보세요!</p>';
  } else {
    box.innerHTML = r.items.map(madeCardHtml).join('');
  }
  fillAds();
}

/* ── 만든 퀴즈 풀기 (/u/<코드>/) ── */

async function renderUserQuiz(code) {
  play = null;
  const known = QUIZZES.find((q) => q.id === `u-${code}`);
  if (!known) {
    document.title = '퀴즈 불러오는 중 · 맞혀봐';
    app.innerHTML = `
      <div class="play-head">
        <a class="icon-btn" href="/made/" aria-label="만든 퀴즈 목록으로">←</a>
        <span class="counter">퀴즈</span>
      </div>
      <p class="made-empty">불러오는 중…</p>`;
  }

  const data = known || (await sbCall('get_user_quiz', { p_code: code }));
  if (location.pathname.replace(/\/+$/, '') !== `/u/${code}`) return; // 그 사이 딴 데로 갔으면 그만
  if (!known) {
    if (!data || !data.ok) {
      document.title = '없는 퀴즈 · 맞혀봐';
      app.innerHTML = `
        <div class="play-head">
          <a class="icon-btn" href="/made/" aria-label="만든 퀴즈 목록으로">←</a>
          <span class="counter">퀴즈</span>
        </div>
        <section class="mk-card">
          <p class="made-empty">${data ? '없는 퀴즈예요. 지워졌거나 신고를 받아 가려졌을 수 있어요.' : '지금은 불러올 수 없어요. 잠시 뒤에 다시 해 주세요.'}</p>
          <a class="btn block" href="/made/">만든 퀴즈 보러 가기</a>
        </section>`;
      return;
    }
    adoptUserQuiz(data);
  }
  sbCall('bump_user_quiz', { p_code: code });
  renderStart(`u-${code}`);
}

// 만든 퀴즈 시작 화면 아래에 붙는 줄 (만든 사람 · 신고 · 내 것이면 지우기)
function userQuizBarHtml(quiz) {
  const isMine = !!mine.key(quiz.code);
  return `
    <div class="umade-bar">
      <span>✏️ ${esc(quiz.maker)} 님이 만든 퀴즈</span>
      <span class="umade-acts">
        ${isMine ? `<button type="button" class="link-btn danger" data-act="udel">지우기</button>` : ''}
        <button type="button" class="link-btn" data-act="ureport">신고</button>
      </span>
    </div>`;
}

function wireUserQuizBar(quiz) {
  app.querySelector('[data-act="ureport"]')?.addEventListener('click', async (e) => {
    if (reported.has(`u${quiz.code}`)) return void alert('이미 신고한 퀴즈예요');
    if (!confirm('이 퀴즈를 신고할까요?')) return;
    e.target.disabled = true;
    await sbTry('report_user_quiz', { p_code: quiz.code });
    reported.add(`u${quiz.code}`);
    e.target.textContent = '신고함';
  });
  app.querySelector('[data-act="udel"]')?.addEventListener('click', async (e) => {
    if (!confirm('내 퀴즈를 지울까요? 되돌릴 수 없어요.')) return;
    e.target.disabled = true;
    const r = await sbTry('delete_user_quiz', { p_code: quiz.code, p_key: mine.key(quiz.code) });
    if (!r.ok) {
      e.target.disabled = false;
      alert(r.error);
      return;
    }
    mine.drop(quiz.code);
    const at = QUIZZES.findIndex((q) => q.id === quiz.id);
    if (at >= 0) QUIZZES.splice(at, 1);
    nav('/made/');
  });
}

// 막 만든 사람에게 주소를 알려 주는 칸
function justMadeHtml(quiz) {
  return `
    <section class="umade-new">
      <h2>🎉 퀴즈가 만들어졌어요!</h2>
      <p>이 주소를 친구한테 보내면 바로 풀 수 있어요.</p>
      <div class="umade-link">
        <input type="text" readonly value="https://quizbwa.co.kr/u/${esc(quiz.code)}/" aria-label="퀴즈 주소">
        <button type="button" class="btn" data-act="ucopy">복사</button>
      </div>
      <p class="umade-note">이 기기에서만 이 퀴즈를 지울 수 있어요. 브라우저 기록을 지우면 지울 수 없게 되니, 주소를 어딘가에 적어 두세요.</p>
    </section>`;
}

/* ───────── 주소 따라 화면 바꾸기 ───────── */
// 주소: /  ·  /q/<퀴즈>/  ·  /games/  ·  /game/<게임>/   (예전 #/… 주소는 자동으로 바꿔 줌)

function nav(path) {
  if (path !== location.pathname) history.pushState(null, '', path);
  route();
}

function legacyHashToPath(hash) {
  const h = hash.replace(/^#/, '');
  if (/^\/q\/[\w-]+/.test(h) || /^\/game\/[\w-]+/.test(h)) return h.replace(/\/?$/, '/');
  if (h.startsWith('/games')) return '/games/';
  if (h.startsWith('/quizzes')) return '/quizzes/';
  if (h.startsWith('/rankings')) return '/rankings/';
  return '/';
}

function route() {
  if (location.hash.startsWith('#/')) history.replaceState(null, '', legacyHashToPath(location.hash));
  window.scrollTo(0, 0);
  if (typeof stopGame === 'function') stopGame();
  stopMelody();
  const path = location.pathname.replace(/\/+$/, '') || '/';
  const q = path.match(/^\/q\/([\w-]+)$/);
  const g = path.match(/^\/game\/([\w-]+)$/);
  const r = path.match(/^\/ranking\/([\w-]+)$/);
  const u = path.match(/^\/u\/([a-z0-9]{4,12})$/);
  const made = u || path === '/made' || path === '/make';
  const tab = made ? 'made' : g || path === '/games' ? 'games' : r || path === '/rankings' ? 'rank' : q || path.startsWith('/quizzes') ? 'quiz' : isFortunePath(path) ? 'fortune' : 'home';
  document.querySelectorAll('.top-tabs a').forEach((el) => {
    if (el.dataset.tab === tab) el.setAttribute('aria-current', 'page');
    else el.removeAttribute('aria-current');
  });
  // 예전 랭킹 퀴즈 주소(/q/rank-…)는 랭킹 탭으로
  if (q && q[1].startsWith('rank-')) {
    history.replaceState(null, '', '/rankings/');
    route();
    return;
  }
  if (q) {
    // 홈의 오답 노트 카드(?wrong=1)는 고르는 화면 없이 바로 시작한다
    if (new URLSearchParams(location.search).get('wrong') === '1') startQuiz(q[1], { wrongOnly: true });
    else renderStart(q[1]);
  }
  else if (u) {
    renderUserQuiz(u[1]);
  } else if (path === '/made') {
    renderMade();
  } else if (path === '/make') {
    renderMake();
  }
  else if (r) {
    play = null;
    renderRanking(r[1]);
  } else if (path === '/rankings') {
    play = null;
    renderRankings();
  }
  else if (g) {
    play = null;
    renderGame(g[1]);
  } else if (path === '/games') {
    play = null;
    renderGamesHome();
  } else if (isFortunePath(path)) {
    renderFortuneRoute(path);
  } else if (path === '/quizzes' || /^\/quizzes\/[\w-]+$/.test(path)) {
    play = null;
    renderQuizList(path.split('/')[2]);
  } else {
    play = null;
    renderHome();
  }
}

// 사이트 안 링크는 새로고침 없이 화면만 바꿈
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href]');
  if (!a) return;
  const href = a.getAttribute('href');
  if (!href.startsWith('/') || href.startsWith('//') || a.target || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  if (/\.(html|xml|txt|png|jpg|svg)$/.test(href)) return;
  if (/^\/(study|guide|admin)(\/|$)/.test(href)) return; // 앱 화면이 아닌 별도 페이지 (안 빼면 홈 화면이 떠 버림)
  e.preventDefault();
  nav(href);
});
window.addEventListener('popstate', route);
route();
