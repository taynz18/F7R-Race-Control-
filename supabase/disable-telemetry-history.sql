-- Retain the live publisher and validation; stop the second, historical copy.
alter table public.f7r_snapshots disable trigger f7r_capture_history;
do $$ declare job bigint; begin
 for job in select jobid from cron.job where jobname='f7r-auto-save-sessions' loop
  perform cron.alter_job(job,active:=false);
 end loop;
end $$;