// 설정값. 바꾼 뒤에는 python3 tools/bump_version.py 로 버전을 올리고 올릴 것.
const CONFIG = {
  // 익명 참여 수 집계 서버 (Apps Script 웹 앱, count_server/). 비우면 집계·인기순 정렬을 안 함.
  COUNT_API: 'https://script.google.com/macros/s/AKfycbxwiyNDSkizFdIYR9GHn5Ps1LmoMxxjaiR9U0gusBWb4IsVhHYW3Pa90_VsiSbQ_7G3/exec',

  // 수파베이스 (점수 분포 → 상위 %, 나중에 댓글·퀴즈 만들기).
  // anon 키는 브라우저에 실리는 공개용 키다. 표마다 RLS를 켜고 쓰기는 함수로만 열어 둔다
  // (supabase/schema.sql). service_role 키는 절대 여기 넣지 않는다.
  // 비워 두면 상위 %를 아예 안 보여 준다.
  SUPABASE: {
    url: 'https://gtcnxngkxfqhqagujfkk.supabase.co',
    key: 'sb_publishable_IcOJnWKSyIh7fzOLx6f1qg_zaZHf6Oa',
  },

  // 카카오톡 공유. 카카오 개발자 사이트(developers.kakao.com)에서
  //   내 애플리케이션 만들기 > 앱 키 > JavaScript 키 를 넣고,
  //   플랫폼 > Web 에 https://quizbwa.co.kr 을 등록하고, 카카오 로그인 없이 쓰는 '카카오톡 공유'를 켠다.
  // 도메인이 등록된 곳에서만 동작하는 공개용 키다. REST API 키·Admin 키는 절대 여기 넣지 않는다.
  // 비워 두면 공유 칸에 카카오톡 버튼이 아예 나오지 않는다 (링크 복사만).
  KAKAO: {
    key: '57b216709e247e30e565aa93c21c9b95',
  },

  // 광고 (Google 애드센스). 승인 후 client와 슬롯 번호를 넣으면 실제 광고가 나온다.
  ADS: {
    client: 'ca-pub-3499693117852626', // 애드센스 게시자 번호 (광고 단위 번호는 아래 slots에)
    slots: {
      homeFeed: '', // 목록 중간 (카드 6개 뒤)
      homeBottom: '', // 목록 맨 아래
      start: '', // 퀴즈 시작 화면 (문제 수·시간 고르는 곳)
      result: '', // 결과 화면
    },
    placeholder: false, // client가 비어 있을 때 '광고 영역' 자리 표시를 보여줄지 (지금은 숨김)
  },
};
