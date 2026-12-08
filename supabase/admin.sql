-- 맞혀봐 관리 화면용 함수 (수파베이스)
--
-- 적용: 대시보드 → SQL Editor → New query 에 붙여 넣고 Run. 여러 번 돌려도 괜찮다.
--
-- 왜 비밀번호를 따로 받나
--   관리 화면(/admin/)은 공개 파일이고, 사이트가 쓰는 키(sb_publishable_…)도 공개다.
--   그래서 '신고된 글 보기·살리기·지우기'는 비밀번호를 같이 보내야만 되게 한다.
--   비밀번호는 그대로 저장하지 않고 sha256으로 바꿔서 한 줄만 둔다.
--   service_role 키는 절대 사이트 코드에 넣지 않는다.
--
-- ※ 비밀번호는 이 파일에 없다. 아래 '비밀번호 정하기'를 대시보드에서 직접 한 번 돌려야 한다.
--
-- 2026-12-08 적용함: 프로젝트 quizbwa

create table if not exists public.admin_secret (
  id      int  primary key default 1,
  pw_hash text not null,
  constraint admin_secret_one_row check (id = 1)
);
alter table public.admin_secret enable row level security;

-- 비밀번호를 계속 찍어 보는 것 막기
create table if not exists public.admin_try (
  at timestamptz not null default now(),
  ok boolean     not null
);
create index if not exists admin_try_at_idx on public.admin_try (at desc);
alter table public.admin_try enable row level security;

-- (예전 판은 아무것도 안 돌려줬다. 돌려주는 꼴이 바뀌면 먼저 지워야 바꿀 수 있다)
drop function if exists public.admin_check(text);

-- 비밀번호 확인. 맞으면 빈 문자열, 틀리면 까닭을 돌려준다.
-- ※ 예외(raise)를 쓰면 그 거래가 통째로 되돌려져서 '틀렸다'는 기록까지 사라진다.
--    그래서 여기선 예외 대신 글귀를 돌려주고, 부르는 쪽이 {ok:false}로 내보낸다.
create or replace function public.admin_check(p_pw text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_hash text;
  v_bad  int;
begin
  select count(*) into v_bad
    from admin_try t where not t.ok and t.at > now() - interval '10 minutes';

  -- 찍어 보는 사람을 느리게 만든다. 맞는 비밀번호는 막지 않으니 관리자가 잠기지 않는다
  if v_bad >= 5 then
    perform pg_sleep(least(v_bad * 0.3, 3));
  end if;

  select pw_hash into v_hash from admin_secret where id = 1;
  if v_hash is null then
    return '관리 비밀번호가 아직 정해지지 않았어요';
  end if;

  if v_hash <> encode(sha256(convert_to(coalesce(p_pw, ''), 'UTF8')), 'hex') then
    insert into admin_try (ok) values (false);
    return '비밀번호가 맞지 않아요';
  end if;

  insert into admin_try (ok) values (true);
  delete from admin_try where at < now() - interval '1 day';
  return '';
end;
$$;

-- 관리 화면이 한 번에 받아 가는 것: 신고된 댓글 · 신고된 퀴즈 · 최근 만든 퀴즈 · 숫자 몇 개
create or replace function public.admin_board(p_pw text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cmts   json;
  v_quizzes json;
  v_recent json;
  v_err    text;
begin
  v_err := admin_check(p_pw);
  if v_err <> '' then
    return json_build_object('ok', false, 'error', v_err);
  end if;

  select coalesce(json_agg(row_to_json(t)), '[]'::json) into v_cmts
  from (
    select c.id, c.quiz_id, c.nickname, c.body, c.created_at, c.reports, c.hidden
    from comments c
    where c.reports > 0 or c.hidden
    order by c.hidden desc, c.reports desc, c.id desc
    limit 100
  ) t;

  select coalesce(json_agg(row_to_json(t)), '[]'::json) into v_quizzes
  from (
    select q.code, q.title, q.nickname, q.created_at, q.plays, q.reports, q.hidden,
           (select count(*) from user_question n where n.quiz_id = q.id) as n
    from user_quiz q
    where q.reports > 0 or q.hidden
    order by q.hidden desc, q.reports desc, q.id desc
    limit 100
  ) t;

  select coalesce(json_agg(row_to_json(t)), '[]'::json) into v_recent
  from (
    select q.code, q.title, q.nickname, q.created_at, q.plays, q.reports, q.hidden,
           (select count(*) from user_question n where n.quiz_id = q.id) as n
    from user_quiz q
    order by q.id desc
    limit 30
  ) t;

  return json_build_object(
    'ok', true,
    'reported_comments', v_cmts,
    'reported_quizzes', v_quizzes,
    'recent_quizzes', v_recent,
    'stats', json_build_object(
      'comments',        (select count(*) from comments),
      'comments_hidden', (select count(*) from comments where hidden),
      'comments_today',  (select count(*) from comments where created_at > now() - interval '1 day'),
      'quizzes',         (select count(*) from user_quiz),
      'quizzes_hidden',  (select count(*) from user_quiz where hidden),
      'quizzes_today',   (select count(*) from user_quiz where created_at > now() - interval '1 day'),
      'quiz_plays',      (select coalesce(sum(plays), 0) from user_quiz)
    )
  );
end;
$$;

-- 댓글 하나 손보기. p_do: 'show'(다시 보이기) · 'hide'(가리기) · 'delete'(지우기)
create or replace function public.admin_comment(p_pw text, p_id bigint, p_do text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_err text;
begin
  v_err := admin_check(p_pw);
  if v_err <> '' then
    return json_build_object('ok', false, 'error', v_err);
  end if;

  if p_do = 'show' then
    update comments set hidden = false, reports = 0 where id = p_id;
  elsif p_do = 'hide' then
    update comments set hidden = true where id = p_id;
  elsif p_do = 'delete' then
    delete from comments where id = p_id;
  else
    return json_build_object('ok', false, 'error', '무슨 일을 할지 알 수 없어요');
  end if;

  return json_build_object('ok', true);
end;
$$;

-- 만든 퀴즈 하나 손보기. 지우면 그 퀴즈 댓글과 점수 집계도 같이 지운다
create or replace function public.admin_quiz(p_pw text, p_code text, p_do text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_err text;
begin
  v_err := admin_check(p_pw);
  if v_err <> '' then
    return json_build_object('ok', false, 'error', v_err);
  end if;

  if p_do = 'show' then
    update user_quiz set hidden = false, reports = 0 where code = p_code;
  elsif p_do = 'hide' then
    update user_quiz set hidden = true where code = p_code;
  elsif p_do = 'delete' then
    delete from user_quiz   where code = p_code;
    delete from comments    where quiz_id = 'u-' || p_code;
    delete from score_hist  where quiz_id = 'u-' || p_code;
  else
    return json_build_object('ok', false, 'error', '무슨 일을 할지 알 수 없어요');
  end if;

  return json_build_object('ok', true);
end;
$$;

revoke all on function public.admin_check(text)                 from public;
revoke all on function public.admin_board(text)                from public;
revoke all on function public.admin_comment(text, bigint, text) from public;
revoke all on function public.admin_quiz(text, text, text)      from public;

-- admin_check 는 화면에서 직접 부를 일이 없다 (다른 함수가 안에서 쓴다)
grant execute on function public.admin_board(text)                to anon, authenticated;
grant execute on function public.admin_comment(text, bigint, text) to anon, authenticated;
grant execute on function public.admin_quiz(text, text, text)      to anon, authenticated;

-- ───────────────────────────────────────────────────────────────
-- 비밀번호 정하기 (한 번만, 대시보드에서 직접)
--
-- 아래 줄의 여기에당신의비밀번호 를 쓰려는 비밀번호로 바꿔서 이 줄만 따로 실행한다.
-- 10자 넘게, 사이트 로그인 비밀번호와는 다른 것으로. 실행한 뒤에는 이 창을 지워도 된다.
-- 바꾸고 싶으면 같은 줄을 새 비밀번호로 다시 실행하면 된다.
--
-- insert into public.admin_secret (id, pw_hash)
-- values (1, encode(sha256(convert_to('여기에당신의비밀번호', 'UTF8')), 'hex'))
-- on conflict (id) do update set pw_hash = excluded.pw_hash;
-- ───────────────────────────────────────────────────────────────
