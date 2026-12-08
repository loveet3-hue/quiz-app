-- 맞혀봐 수파베이스 스키마
--
-- 적용하는 법: 수파베이스 대시보드 → SQL Editor → New query 에 이 파일을 통째로
-- 붙여 넣고 Run. 여러 번 돌려도 탈이 없게 써 뒀다.
-- (-- 로 시작하는 설명 줄을 빼면 나머지는 전부 영문이라, 브라우저로 직접
--  입력할 때도 글자가 깨지지 않는다. 실제로 돌아가는 문장은 똑같다.)
--
-- 중요 — anon 키는 브라우저에 그대로 실려 누구나 볼 수 있다(저장소도 공개).
-- 그래서 표마다 RLS(줄 단위 보안)를 켜고, 쓰기는 아래 함수로만 할 수 있게 막는다.
-- 표에 정책(policy)을 하나도 안 만들면 anon 키로는 그 표를 직접 읽지도 쓰지도 못한다.
-- 사이트에 넣는 키는 Settings → API Keys 의 Publishable key(sb_publishable_…)다.
-- 바로 아래 Secret keys(sb_secret_…)는 RLS를 통과하는 키라 절대 넣지 않는다.
--
-- 2026-12-08 적용함: 프로젝트 quizbwa (서울, 무료)

-- ───────── 점수 분포 (상위 % 계산용) ─────────
-- 판마다 한 줄씩 쌓으면 한없이 커지니, (퀴즈, 문제 수, 점수)별 횟수만 센다.
-- 누가 풀었는지는 받지도 저장하지도 않는다.
create table if not exists public.score_hist (
  quiz_id text     not null,
  total   smallint not null,  -- 그 판의 문제 수 (10, 20, 50, 전체…)
  score   smallint not null,  -- 맞힌 개수
  n       integer  not null default 0,
  primary key (quiz_id, total, score)
);

alter table public.score_hist enable row level security;
-- 정책을 일부러 하나도 만들지 않는다 → anon 은 이 표를 직접 건드릴 수 없다.

-- 한 판이 끝나면 부르는 함수.
-- 기록을 하나 더하고, 그 점수가 상위 몇 %인지와 지금까지 몇 판인지 돌려준다.
create or replace function public.report_score(p_quiz text, p_total int, p_score int)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plays bigint;
  v_above bigint;
  v_pct   int;
begin
  -- 이상한 값으로 표를 불리지 못하게 막는다
  if p_quiz !~ '^[a-z0-9_-]{1,40}$' then
    raise exception 'bad quiz id';
  end if;
  if p_total < 1 or p_total > 500 then
    raise exception 'bad total';
  end if;
  if p_score < 0 or p_score > p_total then
    raise exception 'bad score';
  end if;

  insert into score_hist (quiz_id, total, score, n)
  values (p_quiz, p_total, p_score, 1)
  on conflict (quiz_id, total, score) do update set n = score_hist.n + 1;

  select coalesce(sum(n), 0) into v_plays
    from score_hist where quiz_id = p_quiz and total = p_total;
  select coalesce(sum(n), 0) into v_above
    from score_hist where quiz_id = p_quiz and total = p_total and score > p_score;

  -- 나보다 잘한 사람이 v_above 명 → 나는 (v_above + 1)번째 → 상위 몇 %
  v_pct := ceil((v_above + 1)::numeric * 100 / greatest(v_plays, 1));
  return json_build_object(
    'plays', v_plays,
    'percent', least(greatest(v_pct, 1), 100)
  );
end;
$$;

revoke all on function public.report_score(text, int, int) from public;
grant execute on function public.report_score(text, int, int) to anon, authenticated;

-- 퀴즈별 총 플레이 수 (목록의 인기순 정렬에 쓸 수 있다. 지금은 Apps Script 집계를 쓰는 중)
create or replace function public.quiz_plays()
returns json
language sql
security definer
set search_path = public
as $$
  select coalesce(json_object_agg(quiz_id, n), '{}'::json)
  from (select quiz_id, sum(n)::bigint as n from score_hist group by quiz_id) t;
$$;

revoke all on function public.quiz_plays() from public;
grant execute on function public.quiz_plays() to anon, authenticated;
