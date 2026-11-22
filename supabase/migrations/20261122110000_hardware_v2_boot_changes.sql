-- Boot reply (device_member_list) also carries "changes", like every other reader reply. Applied as an in-place edit
-- of the live body (adds 'changes', v_sync->'changes' before 'removed').
do $do$
declare d text;
begin
  d := pg_get_functiondef('public.device_member_list(text,text)'::regprocedure);
  if position($a$'removed', v_sync->'removed'$a$ in d) = 0 then raise exception 'anchor not found'; end if;
  if position($a$'changes', v_sync->'changes'$a$ in d) > 0 then return; end if;
  execute replace(d, $a$'removed', v_sync->'removed'$a$, $b$'changes', v_sync->'changes', 'removed', v_sync->'removed'$b$);
end
$do$;
