// 랭킹 탭: 순위표마다 1위만 가려 두고 맞혀 본 뒤, 전체 순위를 링크와 함께 보여준다.
// 주소: /rankings/ (목록), /ranking/<id>/ (순위표). 데이터는 data/rankings.js
'use strict';

// 사이트·앱·서비스는 공식 주소로 연결 (없으면 위키백과 검색)
const RANK_LINKS = {
  구글: 'https://www.google.com', 유튜브: 'https://www.youtube.com', 페이스북: 'https://www.facebook.com',
  인스타그램: 'https://www.instagram.com', 챗GPT: 'https://chatgpt.com', 빙: 'https://www.bing.com',
  야후: 'https://www.yahoo.com', 얀덱스: 'https://yandex.com', 덕덕고: 'https://duckduckgo.com',
  크롬: 'https://www.google.com/chrome/', 사파리: 'https://www.apple.com/safari/', 엣지: 'https://www.microsoft.com/edge',
  파이어폭스: 'https://www.mozilla.org/firefox/', '삼성 인터넷': 'https://www.samsung.com/sec/apps/samsung-internet/',
  웨일: 'https://whale.naver.com', 윈도우: 'https://www.microsoft.com/windows', macOS: 'https://www.apple.com/macos/',
  '크롬 OS': 'https://www.google.com/chromebook/', 'X(트위터)': 'https://x.com', 핀터레스트: 'https://www.pinterest.com',
  제미나이: 'https://gemini.google.com', 클로드: 'https://claude.ai', 딥시크: 'https://www.deepseek.com', 그록: 'https://grok.com',
  아마존: 'https://www.amazon.com', 테무: 'https://www.temu.com', 이베이: 'https://www.ebay.com', 월마트: 'https://www.walmart.com',
  트위치: 'https://www.twitch.tv', 로블록스: 'https://www.roblox.com', 스팀: 'https://store.steampowered.com',
  체스닷컴: 'https://www.chess.com', 포키: 'https://poki.com', 삼성: 'https://www.samsung.com', 애플: 'https://www.apple.com',
  샤오미: 'https://www.mi.com', LG: 'https://www.lg.com', AWS: 'https://aws.amazon.com', 마이크로소프트: 'https://www.microsoft.com',
  넷플릭스: 'https://www.netflix.com', 카카오톡: 'https://www.kakaocorp.com/page/service/service/KakaoTalk',
  네이버: 'https://www.naver.com', 티빙: 'https://www.tving.com', 쿠팡플레이: 'https://www.coupangplay.com',
  웨이브: 'https://www.wavve.com', '디즈니+': 'https://www.disneyplus.com', 밴드: 'https://band.us', 틱톡: 'https://www.tiktok.com',
  '네이버 카페': 'https://section.cafe.naver.com', 배달의민족: 'https://www.baemin.com', 쿠팡이츠: 'https://www.coupangeats.com',
  요기요: 'https://www.yogiyo.co.kr', '유튜브 뮤직': 'https://music.youtube.com', 스포티파이: 'https://www.spotify.com',
  멜론: 'https://www.melon.com', 지니뮤직: 'https://www.genie.co.kr', 쿠팡: 'https://www.coupang.com',
  알리익스프레스: 'https://www.aliexpress.com', 파이썬: 'https://www.python.org',
  '비주얼 스튜디오 코드': 'https://code.visualstudio.com', 타입스크립트: 'https://www.typescriptlang.org',
};

function rankLink(name, board) {
  if (RANK_LINKS[name]) return RANK_LINKS[name];
  const t = board.title;
  if (/유튜브|MV|좋아요 영상/.test(t) && !/국가/.test(t)) return `https://www.youtube.com/results?search_query=${encodeURIComponent(name)}`;
  if (/스포티파이/.test(t)) return `https://open.spotify.com/search/${encodeURIComponent(name)}`;
  return `https://ko.wikipedia.org/w/index.php?search=${encodeURIComponent(name.replace(/\s*\(.*?\)\s*/g, ' ').trim())}`;
}

// 내가 맞힌/못 맞힌 랭킹 (이 기기에만 저장)
// 검색용 제목: 검색어가 '○○ 우승 횟수 순위'·'○○ 순위' 꼴로 들어와서 거기에 맞춤 (정적 페이지 build_pages.js 도 이걸 씀)
//   '롤드컵 최다 우승 팀 (2025)' → '롤드컵 팀별 우승 횟수 순위 TOP 9 (2025)'
function rankSeoTitle(b) {
  const m = b.title.match(/^(.*?)\s*\(([^)]*)\)$/);
  let [base, when] = m ? [m[1], m[2]] : [b.title, ''];
  base = base
    .replace(/ 최다 우승 (팀|선수|국가|감독|리그)$/, (_, who) => ` ${who}별 우승 횟수`)
    .replace(/ 최다 우승국?$/, ' 우승 횟수')
    .replace(/네이션스컵 최다$/, '네이션스컵 우승 횟수')
    .replace(/^남아메리카/, '남미(남아메리카)'); // 검색어는 대부분 '남미'
  return `${base}${/순위/.test(base) ? '' : ' 순위'} TOP ${b.items.length}${when ? ` (${when})` : ''}`;
}

// 검색 상위 랭킹의 배경 설명 (1위 이름은 쓰지 않음 — 맞히기 전에 보이는 글)
const RANK_NOTES = {
  'sports-11': '오버워치 리그는 도시 연고 방식으로 운영된 e스포츠 리그예요. 2023년 시즌을 끝으로 리그가 문을 닫아서 우승 기록도 여기서 멈춰 있어요.',
  'sports-7': 'LEC는 유럽 리그 오브 레전드 리그예요. 2019년에 EU LCS에서 지금 이름으로 바뀌었고, 이 표는 이름이 바뀌기 전 기록까지 합친 숫자예요.',
  'sports-6': 'LPL은 중국 리그 오브 레전드 리그예요. 한 해에 봄과 여름 두 번 정규 시즌을 치르기 때문에 우승 팀도 한 해에 둘씩 나와요.',
  'sports-5': 'MSI는 각 지역 봄 시즌 우승 팀이 모여 겨루는 대회예요. 2015년에 시작했고, 롤드컵과 함께 라이엇이 여는 두 개의 국제 대회 중 하나예요.',
  'sports-3': '선수나 팀이 아니라 지역 리그별로 센 숫자예요. 한 팀이 여러 번 우승해도 그 팀이 속한 리그의 횟수로 들어가요.',
  'sports-8': '메이저는 게임사 밸브가 직접 후원하는 카운터스트라이크 공식 대회예요. 상금과 권위가 가장 높아서 여기서 우승해야 최고로 쳐 줘요.',
  'sports-9': '디 인터내셔널은 도타2 최대 대회예요. 게임 안에서 파는 아이템 수익으로 상금을 모으는 방식이라 한때 e스포츠 사상 최고 상금을 기록했어요.',
  'sports-10': '클럽이 아니라 국가대표팀이 겨루는 대회예요. 대회가 열리지 않고 건너뛴 해가 있어서 우승 횟수가 지나온 연도 수와 맞지 않아요.',
  'sports-12': 'GSL은 한국에서 열리는 스타크래프트2 대회예요. 코드S는 그중 최상위 리그이고, 아래 등급인 코드A를 통과해야 올라갈 수 있었어요.',
  'sports-13': '월드컵은 1930년에 시작해 4년마다 열려요. 다만 1942년과 1946년은 제2차 세계대전 때문에 열리지 못했어요.',
  'sports-18': '아프리카 네이션스컵은 2년마다 열리는 아프리카 대륙 축구 대회예요. 1957년에 시작했고, 유럽 리그가 한창일 때 열려서 소속 클럽과 일정이 부딪히는 일이 잦아요.',
  'sports-22': 'A매치는 FIFA가 인정한 국가대표 공식 경기예요. 현역 선수가 상위권에 있으면 경기를 치를 때마다 숫자가 올라가서 순위가 바뀌어요.',
  'sports-23': '발롱도르는 프랑스 축구 잡지가 1956년부터 주는 상이에요. 처음에는 유럽 국적 선수만 받을 수 있었는데, 1995년부터 유럽 클럽에서 뛰는 모든 선수로 범위가 넓어졌어요.',
  'sports-25': '1992년에 유러피언컵에서 챔피언스리그로 이름이 바뀌었는데, 이 표는 두 시절 기록을 합쳐서 세요. 본선에 오르기 전 예선 경기 득점은 보통 빼요.',
  'sports-26': '감독으로 우승 트로피를 들어 올린 횟수예요. 같은 사람이 선수로 받은 우승은 여기 들어가지 않아요.',
  'sports-30': '라리가 정규 리그 경기에서 넣은 골만 센 숫자예요. 국왕컵이나 챔피언스리그에서 넣은 골은 빠져 있어요.',
  'sports-31': '유벤투스는 2000년대 중반 승부조작 사건으로 우승 두 번이 취소됐어요. 그래서 이 숫자는 그 두 번을 뺀 공식 기록이에요.',
  'sports-34': '1971년 UEFA컵으로 시작해서 2009년에 유로파리그로 이름이 바뀌었어요. 이 표는 두 시절 우승을 합쳐서 세요.',
  'sports-37': '정규 시즌에서 넣은 점수만 센 숫자예요. 플레이오프 득점은 따로 집계해서 여기 들어가지 않아요.',
  'sports-39': '파이널 MVP는 1969년부터 주기 시작했어요. 2009년부터는 이 상에 빌 러셀의 이름을 붙여서 부르고 있어요.',
  'sports-40': '빌 러셀은 보스턴 셀틱스에서 뛴 13시즌 동안 11번 우승했어요. 상위권이 거의 다 1950~60년대 셀틱스 전성기 선수들이에요.',
  'sports-42': '상위권 일부 선수는 약물 논란이 있어서 기록을 두고 말이 많아요. 다만 공식 기록으로는 그대로 인정되고 있어요.',
  'sports-43': '피트 로즈는 선수 시절 도박 문제로 영구 실격을 받아 명예의 전당에 오르지 못했어요. 하지만 안타 기록 자체는 공식 기록으로 남아 있어요.',
  'sports-44': '사이영상은 각 리그에서 가장 뛰어난 투수에게 주는 상이에요. 1956년에는 양 리그를 통틀어 한 명만 뽑았고, 1967년부터 리그별로 따로 뽑고 있어요.',
  'sports-45': 'WBC는 2006년에 시작한 야구 국가대항전이에요. 올림픽과 달리 메이저리그 선수도 나올 수 있어서 각 나라가 최강 전력을 꾸릴 수 있어요.',
  'sports-47': '팀 이름이 바뀌기 전 기록까지 합친 숫자예요. KIA 타이거즈의 우승에는 해태 타이거즈 시절에 거둔 아홉 번이 들어가 있어요.',
  'sports-48': '현역 선수가 상위권에 있어서 순위가 계속 바뀌어요. 이승엽의 기록에는 일본 프로야구에서 친 홈런이 들어가지 않아요.',
  'sports-60': '마거릿 코트의 기록은 절반 넘는 횟수가 프로 선수 출전이 허용되기 전에 나온 거예요. 그래서 오픈 시대 이후 선수와 그대로 비교하기 어렵다는 말이 늘 따라붙어요.',
  'sports-67': '크리켓 월드컵은 4년마다 열리고, 한 경기가 하루 종일 걸리는 ODI 방식으로 치러요. 과거 영국의 영향을 받은 나라들이 주로 강해요.',
  'speed-1': '출발 신호가 울린 뒤 0.1초보다 빨리 발을 떼면 사람이 반응할 수 없는 시간으로 보고 부정 출발로 처리해요. 그래서 출발 반응 속도도 기록의 일부예요.',
  'speed-4': '마라톤은 코스마다 오르내림이 달라서, 공인 기록으로 인정받으려면 출발점과 도착점의 고도 차이 같은 조건을 맞춰야 해요.',
  'speed-11': '수상 속도 기록은 같은 구간을 양쪽 방향으로 한 번씩 달린 평균으로 재요. 물 위에서는 작은 흔들림도 큰 사고로 이어져서, 기록에 도전하다 목숨을 잃은 사람도 있어요.',
  'speed-13': '태양에 가까울수록 중력이 더 세게 당기기 때문에 더 빨리 돌아요. 그래서 공전 속도 순서가 태양에서 가까운 순서와 거의 같아요.',
  'speed-15': '탈출 속도는 그 행성의 중력을 벗어나는 데 필요한 최소 속도예요. 질량이 클수록, 반지름이 작을수록 더 빨라야 해요.',
  'speed-20': '폴포지션은 예선에서 가장 빠른 기록을 내서 맨 앞자리에서 출발하는 것을 말해요. 추월이 어려운 F1에서는 예선 성적이 결과에 큰 영향을 줘요.',
  'speed-21': '레이스 중 한 바퀴를 가장 빨리 돈 드라이버에게 주는 기록이에요. 2019년부터 2024년까지는 10위 안에 들면서 이 기록을 세우면 1점을 더 줬어요.',
  'speed-22': '개봉한 날부터 천만 번째 관객이 든 날까지 걸린 날짜예요. 상영관을 많이 잡을수록 유리해서 최근 영화가 기록을 줄이기 쉬워요.',
  'world-1': '러시아 한 나라가 지구 육지 넓이의 약 9분의 1을 차지해요. 2위 캐나다와도 차이가 많이 나요.',
  'world-2': '2023년에 인도가 중국을 처음으로 넘어섰어요. 나라가 직접 세는 인구조사와 UN 추정치는 숫자가 조금씩 달라요.',
  'world-3': '바티칸은 로마 시내 안에 있는 나라예요. 1929년 라테란 조약으로 이탈리아와 따로 독립국이 됐어요.',
  'world-8': '2011년에 남수단이 수단에서 갈라져 나오면서 수단의 면적이 크게 줄고 순위도 내려갔어요.',
  'world-9': '나이지리아 한 나라에 아프리카 전체 인구의 약 6분의 1이 살아요. 상위권 나라들은 인구가 빠르게 늘고 있어서 순위도 자주 바뀌어요.',
  'world-13': '러시아와 튀르키예는 영토가 유럽과 아시아에 걸쳐 있어서 이 표에서는 뺐어요. 넣으면 러시아가 1위가 돼요.',
  'world-16': '알프스에는 높이 4,000m가 넘는 봉우리가 80개 넘게 있어요. 1위 몽블랑은 프랑스와 이탈리아 국경에 걸쳐 있어요.',
  'world-18': '킬리만자로는 산맥의 일부가 아니라 평지에 홀로 솟은 화산이에요. 적도 가까이에 있는데도 꼭대기에는 만년설이 덮여 있어요.',
  'world-21': '나일강은 아마존강과 세계에서 가장 긴 강 자리를 다퉈요. 강의 시작점을 어디로 잡느냐에 따라 순위가 뒤바뀌어요.',
  'world-23': '길이가 아니라 흐르는 물의 양으로 센 순위예요. 아마존강 하나가 바다로 흘러드는 강물의 약 5분의 1을 차지해서 2위와 다섯 배 넘게 차이가 나요.',
  'world-25': '바이칼호는 깊이뿐 아니라 담고 있는 민물의 양도 세계에서 가장 많아요. 지구 지표면 민물의 약 5분의 1이 이 호수 하나에 들어 있어요.',
  'world-27': '사막은 모래가 아니라 비가 적게 오는 땅을 기준으로 정해요. 그래서 얼음으로 덮인 남극과 북극도 사막에 들어가요.',
  'world-30': '태평양 하나가 지구 바다 넓이의 거의 절반을 차지해요. 남극해는 2000년에 국제수로기구가 다섯 번째 대양으로 인정했지만 모든 나라가 그대로 따르는 건 아니라서, 대양을 네 개로만 나누는 자료도 아직 많아요. 바다는 육지처럼 눈에 보이는 경계가 없어서 어디까지를 한 대양으로 볼지 기관마다 조금씩 다르게 정해요.',
  'world-32': '수증기를 뺀 마른 공기를 기준으로 한 비율이에요. 실제 공기에는 날씨와 지역에 따라 수증기가 0~4%쯤 섞여 있어요.',
  'world-33': '산소와 규소 둘만 합쳐도 지각 질량의 4분의 3이 넘어요. 이 둘이 결합한 규산염 광물이 암석의 대부분을 이루고 있어요.',
  'world-39': '건물 높이는 꼭대기 첨탑까지 재요. 나중에 달 수 있는 안테나는 빼고 설계에 포함된 첨탑은 넣는 것이 국제 기준이에요.',
  'world-46': '2006년에 명왕성이 행성에서 빠지면서 수성이 가장 작은 행성이 됐어요. 수성은 목성의 위성 가니메데보다도 작아요.',
  'world-47': '가니메데는 행성인 수성보다도 커요. 그래도 위성으로 분류하는 건 태양이 아니라 목성 둘레를 돌기 때문이에요.',
  'world-51': '목성은 지구보다 훨씬 큰데도 10시간이 안 되어 한 바퀴를 돌아요. 너무 빨리 도는 탓에 적도 쪽이 바깥으로 불룩하게 부풀어 있어요.',
  'world-52': '지구가 1위지만, 중력에 눌려 다져진 효과를 빼고 계산하면 수성이 더 조밀해요. 수성은 크기에 비해 금속으로 된 핵이 아주 커요.',
  'world-55': '왜소행성은 둥글 만큼 크지만 자기 궤도 주변을 정리하지 못한 천체를 말해요. 2006년에 이 분류가 생기면서 명왕성이 행성에서 빠졌어요.',
  'world-65': '특별시와 광역시만 놓고 센 순위예요. 수원이나 용인처럼 인구가 100만 명을 넘어도 광역시가 아닌 도시는 여기 들어가지 않아요. 또 주민등록을 해 둔 사람 수가 기준이라, 낮 동안 그 도시에서 일하거나 공부하는 사람까지 더한 수와는 차이가 꽤 나요.',
  'world-67': '간척과 섬 때문에 면적은 조금씩 달라져요. 경상북도는 2023년에 군위군이 대구광역시로 넘어가면서 면적이 줄었어요.',
  'world-70': '브라질 한 나라에 남아메리카 인구의 절반 가까이가 살아요. 남아메리카는 12개 독립국과 프랑스령 기아나로 이루어져 있어요.',
  'world-71': '아시아에 세계 인구의 약 60%가 살아요. 1위와 2위 두 나라만 합쳐도 세계 인구의 3분의 1이 넘어요.',
  'web-5': '데스크톱과 노트북만 센 숫자예요. 휴대폰과 태블릿까지 넣으면 안드로이드가 1위로 올라가요.',
  'web-6': 'SNS를 쓰는 사람 수가 아니라, 그 SNS에서 다른 웹사이트로 넘어간 방문을 센 수치예요. 앱 안에서만 머무는 서비스는 낮게 나와요.',
  'web-8': '앱이 아니라 웹사이트 방문 수 기준이에요. 앱으로 주로 사는 나라의 서비스는 실제 거래 규모보다 순위가 낮게 나와요.',
  'web-14': '나라 전체의 평균 다운로드 속도예요. 국토가 좁고 인구가 모여 사는 나라가 망을 깔기 쉬워서 유리해요.',
  'web-18': '채널이 올린 모든 영상의 조회수를 더한 값이에요. 같은 영상을 반복해서 보는 어린이 채널이나 음악 채널이 특히 유리해요.',
  'web-40': '카카오톡 같은 메신저는 빼고 센 숫자예요. 한 달 동안 그 앱을 한 번이라도 쓴 사람 수를 기준으로 해요.',
  'sales-6': '전 세계 극장 수입을 합친 금액이에요. 코로나 유행으로 닫혔던 극장이 다시 열리던 때라, 그 직전 두 해보다 숫자가 크게 회복된 해예요.',
  'sales-15': '테트리스는 나온 기종이 워낙 많아 집계 기준이 자료마다 달라요. 그래서 보통 마인크래프트와 함께 1위로 묶어서 이야기해요.',
  'sales-18': '본편 시리즈만 센 숫자예요. 포켓몬 고 같은 외전이나 모바일 게임은 빠져 있어요.',
  'sales-19': '시장조사 회사 Circana가 미국 시장을 달마다 집계한 자료예요. 판매 개수가 아니라 매출 기준이라 값이 비싼 신작이 유리해요.',
  'sales-20': '수십 년에 걸쳐 팔린 수라 정확히 세기 어려워서 추정치를 써요. 집계하는 곳마다 숫자가 달라서 순위도 조금씩 바뀌어요.',
  'sales-21': '앨범과 싱글을 모두 더한 추정 판매량이에요. 옛날 기록일수록 근거 자료가 적어서 기관마다 숫자 차이가 커요.',
  'sales-25': '티켓을 팔아 거둔 수익을 기준으로 한 순위예요. 물가가 오르면서 티켓값도 함께 올라, 최근에 돈 투어일수록 금액 면에서 유리해요.',
  'sales-35': '출하량은 공장에서 나간 수량이라 소비자가 실제로 산 수와는 달라요. 신제품을 내는 시기에 따라 분기별 순위가 크게 흔들려요.',
  'sales-37': 'AI에 쓰는 반도체 수요가 크게 늘면서 순위가 많이 바뀐 해예요. 회사가 직접 만들어 파는 매출 기준이에요.',
  'sales-40': '같은 차를 나라마다 다른 이름으로 팔기도 해서, 집계하는 곳이 그 이름들을 하나로 묶느냐 나누느냐에 따라 순위가 달라져요.',
  'sales-43': '국내에 새로 등록된 수입 승용차 대수 기준이에요. 개인이 산 차뿐 아니라 법인 이름으로 등록한 차도 함께 들어가요.',
  'sales-48': '소매점에서 팔린 금액 기준이에요. 개수가 아니라 매출이라 한 봉지 값이 비싼 제품이 순위에서 유리해요.',
  'sales-51': '공정거래위원회에 등록하는 정보공개서의 가맹점 수 기준이에요. 가게 수라서 매출이나 인기 순위와는 다를 수 있어요.',
  'sports-46': '일본시리즈는 센트럴리그와 퍼시픽리그 우승팀이 맞붙는 일본 프로야구 결승전이에요. 1950년에 시작했고 7전 4선승제로 열려요. 1965년부터 1973년까지 9년 연속 우승한 팀도 있었어요.',
  'web-4': '휴대폰에 기본으로 깔린 브라우저가 상위권에 많은 게 한국 시장의 특징이에요. 삼성 인터넷은 갤럭시의 기본 브라우저이고, 웨일은 네이버가 만든 브라우저예요.',
  'world-41': '태어나면서 처음 배운 말(모국어) 기준 순위예요. 외국어로 쓰는 사람까지 더하면 순위가 크게 달라져서, 영어가 1위로 올라가요.',
  'web-15': '서버를 직접 사지 않고 인터넷으로 빌려 쓰는 클라우드 시장의 점유율이에요. 아마존·마이크로소프트·구글 세 회사를 흔히 빅3라고 불러요.',
  'speed-3': '200m는 곡선 주로를 달린 뒤 직선으로 들어오는 종목이라 코너를 도는 기술이 중요해요. 뒷바람이 초속 2m를 넘으면 공식 기록으로 인정되지 않아요.',
  'speed-2': '1988년에 세워진 기록이 40년 가까이 깨지지 않고 있어요. 단거리 기록은 뒷바람이 초속 2m 이하일 때만 공식으로 인정돼요.',
  'sports-2': '롤드컵은 매년 가을 열리는 리그 오브 레전드 세계 대회예요. 선수의 우승 횟수는 우승 팀 명단에 이름을 올린 횟수로 세요.',
  'sports-1': '롤드컵은 2011년에 시작했어요. 표의 젠지 2회는 팀의 전신인 삼성 시절 우승(2014년 삼성 화이트, 2017년 삼성 갤럭시)을 합친 숫자예요.',
  'sales-50': '본사(가맹본부)의 매출 기준이에요. 가맹점이 손님에게 판 금액 전체가 아니라 본사가 가맹점에 재료를 공급하고 받은 돈이 중심이에요. 마리 수 기준 판매량은 대부분의 브랜드가 공개하지 않아서 매출로 비교해요.',
  'world-10': '남아메리카는 12개 독립국과 프랑스령 기아나로 이루어져 있어요. 1·2위 두 나라만 합쳐도 대륙 면적의 60%가 넘어요.',
  'web-2': '웹사이트로 들어오는 검색 유입을 집계한 StatCounter 수치예요. 바이두·얀덱스·네이버처럼 자기 나라에서 강한 검색엔진은 세계 순위로 보면 낮게 나와요.',
  'sports-35': 'K리그는 1983년 슈퍼리그로 시작했어요. 2위 성남 FC의 우승 7회는 성남 일화 천마 시절 기록이에요.',
  'sports-38': '정규 시즌 전체에서 가장 뛰어난 선수에게 주는 상이에요. 챔피언 결정전에서 뽑는 파이널 MVP와는 다른 상이에요.',
  'sales-16': '제조사가 밝힌 누적 출하 대수 기준이에요. 공장에서 나간 수량이라 소비자가 실제로 산 수와는 조금 달라요. 아직 팔리고 있는 기종은 순위가 바뀔 수 있어요.',
  'world-14': '유럽에서 가장 넓은 러시아는 뺀 순위예요. 프랑스는 해외 영토를 뺀 본토 면적으로 계산했어요.',
  'sports-49': 'KBO 리그는 1982년에 출범했고, 정규 시즌 MVP는 기자단 투표로 뽑아요.',
  'world-11': '러시아는 국토 상당 부분이 아시아에 있지만 유럽 나라로 분류하는 경우가 많아 뺐어요.',
  'world-4': '땅이 아주 작은 도시국가가 상위권에 몰려요. 인구를 면적으로 나눈 값이라 땅이 좁을수록 숫자가 크게 나와요.',
  'sports-21': 'A매치는 FIFA가 인정한 국가대표 공식 경기예요. 친선 경기라도 양국 대표팀이 치르면 기록에 들어가요.',
  // 2026-12 추가 — 많이 푸는데 설명이 없어 색인에서 빠져 있던 28개
  'sports-4': 'LCK는 한국의 리그 오브 레전드 프로 리그예요. 2012년에 롤챔스라는 이름으로 시작해 2015년부터 LCK로 불리고 있어요. 한 해에 봄·여름 두 번 정규 시즌을 치르기 때문에 우승 팀도 해마다 둘씩 나와요.',
  'web-28': 'X는 2023년에 트위터에서 이름을 바꿨어요. 팔로워 수는 날마다 움직이고, 일찍 만들어 둔 계정이나 가입할 때 추천 목록에 올랐던 계정이 유리해서 지금의 활동량과 꼭 맞아떨어지지는 않아요.',
  'sales-2': '북미(미국·캐나다) 극장 수입만 더한 순위예요. 물가를 반영하지 않은 그때그때의 금액이라, 표값이 쌌던 옛날 영화는 관객이 훨씬 많았어도 아래쪽에 놓여요.',
  'web-35': '깃허브가 해마다 내는 옥토버스 보고서에서, 공개 저장소에 코드를 올린 사람 수로 센 순위예요. 코드 줄 수가 아니라 사람 수라서 조금만 고쳐도 한 명으로 들어가요.',
  'web-36': '깃허브 계정에 적힌 위치를 기준으로 센 숫자예요. 위치를 비워 두는 사람도 많고 회사 주소를 적는 경우도 있어서, 그 나라의 실제 개발자 인구와는 조금 다를 수 있어요.',
  'sales-3': '2025년에 개봉한 영화의 전 세계 극장 수입을 더한 순위예요. 자국 시장이 아주 큰 나라에서 터진 영화는 해외 개봉이 적어도 위로 올라올 수 있어요.',
  'web-11': 'StatCounter가 웹사이트 접속 기록에서 읽은 기기 정보로 센 점유율이에요. 판매량이 아니라 인터넷을 쓴 기기 기준이라, 한 번 사면 오래 쓰는 브랜드가 조금 유리해요.',
  'sales-10': '영화진흥위원회 통합전산망의 한 해 누적 관객 수 기준이에요. 연말에 개봉한 영화는 관객이 다음 해까지 이어지기 때문에, 한 편의 최종 관객 수와 그해 집계가 서로 다를 수 있어요.',
  'web-1': 'Similarweb이 재는 월간 방문 수 기준이에요. 앱으로 들어간 것은 빼고 웹 접속만 세기 때문에, 주로 앱으로 쓰는 서비스는 실제 이용자 수보다 낮게 나와요.',
  'web-13': '출하량은 제조사가 매장과 통신사에 넘긴 수량이에요. 소비자가 실제로 산 수량과는 달라서, 새 기종을 많이 내보낸 분기에는 숫자가 크게 뛰어요.',
  'web-27': '틱톡 팔로워 수 기준이에요. 틱톡은 추천 영상 하나로 새 계정도 빠르게 퍼질 수 있어서, 다른 곳보다 위아래가 자주 바뀌는 편이에요.',
  'web-34': '스택오버플로가 해마다 개발자에게 직접 묻는 설문이에요. 지난 1년 동안 써 봤다는 응답의 비율이고 여러 개를 고를 수 있어서, 비율을 다 더하면 100%가 넘어요.',
  'sales-12': '2023년 한 해 동안 극장에서 센 누적 관객 수예요. 연말에 개봉한 영화는 관객이 다음 해까지 이어지기 때문에, 한 편의 최종 관객 수와 그해 집계가 서로 다를 수 있어요.',
  'world-5': '대륙을 몇 개로 나누느냐는 기준마다 달라요. 여기서는 7대륙으로 나눈 기준을 썼는데, 유럽과 아시아를 하나로 묶어 유라시아로 보는 곳도 있어요.',
  'web-7': 'Similarweb이 재는 웹 방문 점유율이에요. 앱으로 쓰거나 다른 프로그램 안에 들어가 있는 경우는 빠지기 때문에, 실제 쓰임새보다 낮게 잡히는 서비스도 있어요.',
  'web-9': '게임 분야로 분류된 사이트의 월간 방문 수 기준이에요. 게임을 직접 하는 곳과 남이 하는 것을 보는 곳이 한 표에 섞여 있어요.',
  'web-23': '광고를 띄울 수 있는 이용자 수로 센 숫자예요. 사람 수보다는 계정 수에 가깝고, 인구가 많은 나라일수록 위로 올라오기 쉬워요.',
  'web-33': 'TIOBE 지수는 검색엔진에서 그 언어가 얼마나 검색되는지로 매기는 순위예요. 실제로 쓰는 양이 아니라 관심도에 가까워서, 개발자 설문 순위와는 결과가 다르게 나와요.',
  'web-38': '한 달에 한 번이라도 앱을 연 사람 수(월간 사용자)의 2025년 평균이에요. 얼마나 오래 쓰는지는 보지 않기 때문에, 잠깐만 여는 앱도 똑같이 한 명으로 들어가요.',
  'web-41': '배달 앱의 월간 사용자 수 기준이에요. 한 사람이 앱 두세 개를 깔아 두고 번갈아 쓰는 경우가 많아서, 숫자를 다 더해도 배달을 시키는 사람 수가 되지는 않아요.',
  'web-42': '음악 앱의 월간 사용자 수 기준이에요. 다른 상품에 끼워 주는 앱은 따로 돈을 내지 않아도 깔려 있는 경우가 있어서, 유료 가입자 수와는 다르게 나와요.',
  'web-44': '생성형 AI 앱의 월간 사용자 수 기준이에요. 웹브라우저로만 쓰는 사람은 빠지고, 폰에 깔아서 쓴 경우만 들어가요.',
  'sales-1': '전 세계 극장 수입을 그때그때의 금액 그대로 더한 순위예요. 물가를 반영하지 않아서 표값이 오를수록 최근 영화가 유리하고, 나중에 다시 개봉해서 번 돈도 함께 더해져요.',
  'sales-4': '2024년에 개봉한 영화의 전 세계 극장 수입 기준이에요. 극장에서 번 돈만 세기 때문에 스트리밍이나 굿즈로 번 돈은 들어가지 않아요.',
  'world-6': '대륙별 인구는 유엔 추계를 쓰는 경우가 많아요. 어느 나라를 어느 대륙에 넣느냐에 따라 숫자가 조금씩 달라지는데, 러시아나 튀르키예처럼 두 대륙에 걸친 나라가 대표적이에요.',
  'world-59': '고래와 돌고래는 물고기가 아니라 젖을 먹이는 포유류라서 뺐어요. 이름에 고래가 들어가도 아가미로 숨 쉬고 알을 낳으면 물고기예요. 몸길이는 개체마다 차이가 크고, 바다에서 정확히 재기가 어려워서 자료마다 숫자가 조금씩 달라요. 그래서 여기서는 여러 기록에서 공통으로 인정하는 대략의 최대 길이를 적었어요. 상어는 뼈가 물렁뼈로 된 연골어류라 사람이 아는 보통 물고기(경골어류)와는 무리가 달라요.',
  'world-62': '남한에 있는 산만 모았어요. 북한까지 넣으면 백두산(2,744m)을 비롯해 2,000m가 넘는 산이 여럿 있어서 순위가 완전히 달라져요.',
  'speed-5': '4×100m 계주는 네 사람이 100m씩 이어 달리는 종목이에요. 나라별 역대 최고 기록 기준인데, 바통을 달리면서 주고받기 때문에 네 사람의 100m 기록을 따로 더한 것보다 보통 빨라요.',
  'sports-50': '스탠리컵은 북미 프로 아이스하키 NHL의 우승 트로피예요. 1893년에 처음 수여됐고, 우승 팀 선수의 이름을 트로피에 새겨요.',
};

// 값 문자열 → 숫자와 단위 ('5,278억 원' → 527800000000, '원')
function rankValue(v) {
  const m = String(v || '').replace(/^약\s*/, '').match(/^([\d,.]+)\s*(억|만)?\s*(.*)$/);
  if (!m) return null;
  return { n: parseFloat(m[1].replace(/,/g, '')) * (m[2] === '억' ? 1e8 : m[2] === '만' ? 1e4 : 1), unit: m[3].trim() };
}
function rankNum(n, unit) {
  const t = n >= 1e8 ? `${+(n / 1e8).toFixed(2)}억` : n >= 1e4 ? `${+(n / 1e4).toFixed(1)}만` : `${+n.toFixed(2)}`;
  return `${t}${/[억만]$/.test(t) ? ' ' : ''}${unit}`;
}

// 순위표 아래 설명: 화면과 정적 페이지가 같은 글을 씀. 1위는 접어 둔 칸 안에만
function rankInsightHtml(b) {
  const m = b.title.match(/^(.*?)\s*\(([^)]*)\)$/);
  const [base, when] = m ? [m[1], m[2]] : [b.title, ''];
  const its = b.items;
  const label = (it) => `${esc(it[0])}${it[1] ? `(${esc(it[1])})` : ''}`;
  const lines = [`${esc(base)} 상위 ${its.length}개를 ${when ? `${esc(when)} 기준으로 ` : ''}정리했어요.`];
  if (its[1]) lines.push(`2위 ${label(its[1])}${its[2] ? `, 3위 ${label(its[2])}` : ''}${its.length > 3 ? `, ${its.length}위 ${label(its[its.length - 1])}` : ''} 순이에요.`);
  const a = its[1] && rankValue(its[1][1]);
  const c = its[2] && rankValue(its[2][1]);
  if (a && c && a.unit === c.unit) {
    const d = Math.abs(a.n - c.n);
    lines.push(d === 0 ? '2위와 3위는 기록이 같아요.' : `2위와 3위의 차이: ${esc(rankNum(d, a.unit))}.`);
  }
  const same = RANKINGS.filter((x) => x.group === b.group && x.id !== b.id);
  const at = RANKINGS.filter((x) => x.group === b.group).findIndex((x) => x.id === b.id);
  const rel = [0, 1, 2, 3].map((k) => same[(at + k) % same.length]);
  return `<section class="about rank-about">
    <h2>${esc(base)} 순위 알아보기</h2>
    ${RANK_NOTES[b.id] ? `<p>${esc(RANK_NOTES[b.id])}</p>` : ''}
    <p>${lines.join(' ')}</p>
    <p>${esc(b.q)} (힌트: ${esc(b.hint)}) 순위는 제목에 적힌 시점의 공개 자료로 정리했고, 시간이 지나면 달라질 수 있어요.</p>
    <details><summary>정답과 전체 순위 보기</summary><ol>${its.map((it) => `<li>${label(it)}</li>`).join('')}</ol></details>
    <h3>함께 보면 좋은 랭킹</h3>
    <ul>${rel.map((x) => `<li><a href="/ranking/${x.id}/">${esc(x.title)}</a></li>`).join('')}</ul>
  </section>`;
}

const rankStore = {
  get() {
    try { return JSON.parse(localStorage.getItem('rank-solved') || '{}'); } catch { return {}; }
  },
  set(id, ok) {
    const s = this.get();
    s[id] = ok ? 1 : 0;
    try { localStorage.setItem('rank-solved', JSON.stringify(s)); } catch { /* 무시 */ }
  },
};

const rankList = { group: '전체', query: '' };
const groupOf = (id) => RANK_GROUPS.find((g) => g.id === id);

// 오늘의 랭킹 (날짜마다 바뀜, 같은 날엔 누구에게나 같음)
function todaysRankings(n) {
  const day = new Date().toISOString().slice(0, 10);
  let h = 7;
  for (const ch of day) h = (h * 33 + ch.charCodeAt(0)) >>> 0;
  const out = [];
  for (let i = 0; out.length < n && i < RANKINGS.length * 2; i++) {
    const b = RANKINGS[(h + i * 37) % RANKINGS.length];
    if (!out.includes(b) && !out.some((o) => o.group === b.group)) out.push(b);
  }
  return out;
}

// 홈·목록에 쓰는 순위표 카드 (1위는 ???)
function rankCardHtml(b) {
  const done = rankStore.get()[b.id];
  return `
    <a class="rank-card" href="/ranking/${b.id}/">
      <div class="rank-card-head"><span>${groupOf(b.group).emoji} ${esc(groupOf(b.group).title)}</span>${
        done === undefined ? '' : `<b class="${done ? 'ok' : 'no'}">${done ? '맞힘' : '못 맞힘'}</b>`
      }</div>
      <h3>${esc(b.title)}</h3>
      <ol>
        <li class="q"><i>1</i>${done === undefined ? '???' : esc(b.answer)}</li>
        ${b.items.slice(1, 3).map((it, k) => `<li><i>${k + 2}</i>${esc(it[0])}</li>`).join('')}
      </ol>
    </a>`;
}

// 제목 "세계 방문자 사이트 (2026.9)" → ['세계 방문자 사이트', '2026.9']
const splitTitle = (t) => {
  const m = t.match(/^(.*?)\s*\(([^)]*)\)\s*$/);
  return m ? [m[1], m[2]] : [t, ''];
};

// 목록 한 줄: 제목 · 기준 시점 · 2·3위 미리보기 · 맞힘 표시
function rankRowHtml(b) {
  const done = rankStore.get()[b.id];
  const [name, when] = splitTitle(b.title);
  const preview = b.items.slice(1, 3).map((it, k) => `${k + 2}위 ${esc(it[0])}`).join(' · ');
  return `
    <li><a class="rk-item" href="/ranking/${b.id}/">
      <span class="rk-badge${done === 1 ? ' ok' : done === 0 ? ' no' : ''}">${done === 1 ? '✓' : done === 0 ? '✕' : '1'}</span>
      <span class="rk-main">
        <b>${esc(name)}</b>
        <small>${when ? `<em>${esc(when)}</em>` : ''}${preview}</small>
      </span>
      <span class="rk-go" aria-hidden="true">›</span>
    </a></li>`;
}

function renderRankings() {
  document.title = '랭킹 · 맞혀봐';
  const solved = rankStore.get();
  const nSolved = Object.values(solved).filter((v) => v === 1).length;
  app.innerHTML = `
    <section class="hero">
      <h1>1위를 맞혀 보세요</h1>
      <p>2·3위를 보고 1위를 떠올려 보세요${nSolved ? ` · 지금까지 <b>${nSolved}개</b> 맞힘` : ''}</p>
    </section>
    <input class="search" type="search" placeholder="랭킹 찾기 (예: 유튜브, 롤드컵)" value="${esc(rankList.query)}" aria-label="랭킹 찾기">
    <div class="chips" role="group" aria-label="분류">
      ${['전체', ...RANK_GROUPS.map((g) => g.id)]
        .map((id) => {
          const g = groupOf(id);
          return `<button class="chip" data-g="${id}" aria-pressed="${id === rankList.group}">${g ? esc(g.title) : '전체'}</button>`;
        })
        .join('')}
    </div>
    <div class="rank-sections"></div>
    ${adHtml('homeBottom')}
    ${SITE_FOOT}`;
  const PREVIEW = 6; // '전체'에서는 분류마다 6개만 보여 주고 '모두 보기'
  // 인기순(참여 수 많은 순, 같으면 원래 순서). 참여 수는 퀴즈와 같은 집계 서버에 'rank-<id>'로 셈
  const rankPlays = (plays, b) => plays['rank-' + b.id] || 0;
  const draw = () => {
    const plays = counts.get();
    const q = normalize(rankList.query);
    const all = rankList.group === '전체' && !q;
    const groups = RANK_GROUPS.filter((g) => rankList.group === '전체' || rankList.group === g.id);
    const html = groups
      .map((g) => {
        const list = RANKINGS.filter((b) => b.group === g.id && (!q || normalize(b.title + b.q + b.items.slice(1).map((i) => i[0]).join('')).includes(q)))
          .sort((a, b) => rankPlays(plays, b) - rankPlays(plays, a));
        if (!list.length) return '';
        const shown = all ? list.slice(0, PREVIEW) : list;
        return `<section class="rk-sec">
          <div class="rk-sec-head">
            <span class="rk-emoji" aria-hidden="true">${g.emoji}</span>
            <div><h2>${esc(g.title)}</h2><p>${esc(g.desc)}</p></div>
            <span class="rk-count">${list.length}개</span>
          </div>
          <ul class="rk-list">${shown.map(rankRowHtml).join('')}</ul>
          ${all && list.length > PREVIEW ? `<button class="rk-more" data-more="${g.id}">${esc(g.title)} ${list.length}개 모두 보기 ›</button>` : ''}
        </section>`;
      })
      .join('');
    const box = app.querySelector('.rank-sections');
    box.innerHTML = html || '<p class="empty">찾는 랭킹이 없어요</p>';
    box.querySelectorAll('[data-more]').forEach((btn) =>
      btn.addEventListener('click', () => {
        rankList.group = btn.dataset.more;
        app.querySelectorAll('[data-g]').forEach((x) => x.setAttribute('aria-pressed', x.dataset.g === rankList.group));
        draw();
        window.scrollTo({ top: app.querySelector('.chips').offsetTop - 70 });
      })
    );
  };
  app.querySelector('.search').addEventListener('input', (e) => {
    rankList.query = e.target.value;
    draw();
  });
  app.querySelectorAll('[data-g]').forEach((b) =>
    b.addEventListener('click', () => {
      rankList.group = b.dataset.g;
      app.querySelectorAll('[data-g]').forEach((x) => x.setAttribute('aria-pressed', x === b));
      draw();
    })
  );
  draw();
  counts.refresh().then((fresh) => fresh && app.querySelector('.rank-sections') && draw());
  fillAds();
}

// 받침에 따라 조사 고르기 (숫자·영어로 끝나면 읽는 소리로: 1=일, L=엘 …)
function josa(word, withBatchim, without) {
  const c = String(word).trim().slice(-1);
  const code = c.charCodeAt(0) - 0xac00;
  let has;
  if (code >= 0 && code <= 11171) has = code % 28 !== 0;
  else if (/[0-9]/.test(c)) has = '013678'.includes(c);
  else has = /[lmnr]/i.test(c);
  return has ? withBatchim : without;
}

function renderRanking(id) {
  const b = RANKINGS.find((x) => x.id === id);
  if (!b) {
    nav('/rankings/');
    return;
  }
  const g = groupOf(b.group);
  document.title = `${rankSeoTitle(b)} - 1위는? | 맞혀봐`;
  reportPlay('rank-' + b.id);
  const row = (it, i, reveal) => {
    const [name, val, url] = it;
    const hidden = i === 0 && !reveal;
    return `<li class="rank-row${i === 0 ? ' first' : ''}${hidden ? ' hidden' : ''}">
      <span class="rk-no">${i + 1}</span>
      ${hidden ? '<span class="rank-name">???</span>' : `<a class="rank-name" href="${esc(url || rankLink(name, b))}" target="_blank" rel="noopener">${esc(name)} <span aria-hidden="true">↗</span></a>`}
      ${val && !hidden ? `<span class="rank-val">${esc(val)}</span>` : ''}
    </li>`;
  };
  app.innerHTML = `
    <div class="play-head">
      <button class="icon-btn" data-act="back" aria-label="랭킹 목록으로">←</button>
      <h1 class="page-title">${g.emoji} ${esc(g.title)} 랭킹</h1>
    </div>
    <div class="rank-board">
      <h2>🏆 ${esc(b.title)}</h2>
      <p class="rank-q">${esc(b.q)}</p>
      <ol class="rank-list">${b.items.map((it, i) => row(it, i, false)).join('')}</ol>
    </div>
    <div class="rank-guess">
      <p class="qhint" data-role="hint"></p>
      <div class="answer-form">
        <input class="answer-input" type="text" placeholder="1위는?" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" aria-label="1위 입력">
        <button class="btn" data-act="submit">확인</button>
      </div>
      <div class="sub-actions">
        <button class="link-btn" data-act="hint">힌트 보기</button>
        <button class="link-btn" data-act="pass">모르겠어요</button>
      </div>
    </div>
    <p class="game-result" role="status"></p>
    <div class="game-actions" hidden>
      <button class="btn block" data-act="next">다음 랭킹</button>
      <button class="btn ghost block" data-act="back">랭킹 목록</button>
    </div>
    <p class="rank-src">이름을 누르면 해당 사이트·자료로 이동해요 · 순위는 제목에 적힌 시점 기준</p>
    ${rankInsightHtml(b)}
    ${adHtml('result')}`;
  const input = app.querySelector('.answer-input');
  const resultEl = app.querySelector('.game-result');
  let done = false;

  function reveal(ok, mine) {
    done = true;
    rankStore.set(b.id, ok);
    app.querySelector('.rank-list').innerHTML = b.items.map((it, i) => row(it, i, true)).join('');
    app.querySelector('.rank-row.first').classList.add(ok ? 'ok' : 'no');
    app.querySelector('.rank-guess').hidden = true;
    app.querySelector('.game-actions').hidden = false;
    sfx(ok ? 'win' : 'bad');
    resultEl.innerHTML = ok
      ? `🎉 정답! 1위는 <b>${esc(b.answer)}</b>`
      : `${mine ? `'${esc(mine)}'${josa(mine, '은', '는')} 아니에요. ` : ''}1위는 <b>${esc(b.answer)}</b>${josa(b.answer, '이었어요', '였어요')}`;
  }
  function submit() {
    const v = input.value.trim();
    if (!normalize(v)) {
      input.classList.remove('shake');
      void input.offsetWidth;
      input.classList.add('shake');
      return;
    }
    reveal(!!judge(v, b), v);
  }
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;
    e.preventDefault();
    if (!done) submit();
  });
  app.querySelector('[data-act="submit"]').addEventListener('click', submit);
  app.querySelector('[data-act="hint"]').addEventListener('click', (e) => {
    app.querySelector('[data-role="hint"]').textContent = `힌트: ${b.hint} · 초성 ${chosung(b.answer)}`;
    e.currentTarget.disabled = true;
    input.focus();
  });
  app.querySelector('[data-act="pass"]').addEventListener('click', () => reveal(false, ''));
  app.querySelectorAll('[data-act="back"]').forEach((x) => x.addEventListener('click', () => nav('/rankings/')));
  app.querySelector('[data-act="next"]').addEventListener('click', () => {
    const solved = rankStore.get();
    const pool = RANKINGS.filter((x) => x.group === b.group && x.id !== b.id && solved[x.id] === undefined);
    const rest = pool.length ? pool : RANKINGS.filter((x) => x.id !== b.id && solved[x.id] === undefined);
    const list = rest.length ? rest : RANKINGS.filter((x) => x.id !== b.id);
    const next = list[Math.floor(Math.random() * list.length)];
    nav(`/ranking/${next.id}/`);
  });
  if (!matchMedia('(pointer: coarse)').matches) input.focus(); // 휴대폰은 순위표부터 보이게 키보드를 바로 안 띄움
  fillAds();
}
