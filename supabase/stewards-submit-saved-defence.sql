create or replace function public.f7r_submit_saved_defence(p_id uuid,p_actor text,p_leader boolean,p_value jsonb,p_revision integer)
returns public.f7r_steward_cases language plpgsql security invoker set search_path='' as $$
declare c public.f7r_steward_cases;
begin
 select * into c from public.f7r_steward_cases where id=p_id for update;
 if not found then raise exception 'Case not found'; end if;
 if not coalesce(p_leader,false) or coalesce(p_actor,'') !~ '^[0-9]{17,20}$' or p_actor in (c.reporter_id,c.accused_id) or p_actor is not distinct from c.data->'third'->>'driver_id' then raise exception 'Only uninvolved leadership may submit a saved defence'; end if;
 if p_revision is null or c.revision<>p_revision then raise exception 'Case changed. Review and confirm again'; end if;
 if c.status<>'awaiting_defence_evidence' or c.data ? 'deletion' or c.data->>'kind'='penalty_appeal' or not coalesce((c.data->'report'->>'locked')::boolean,false) or coalesce((c.data->'defence'->>'locked')::boolean,false) then raise exception 'The driver must save their defence first'; end if;
 if length(trim(coalesce(c.data->'defence'->>'statement','')))<1 then raise exception 'The driver must save their statement first'; end if;
 if jsonb_typeof(p_value->'links') is distinct from 'array' or jsonb_typeof(p_value->'clips') is distinct from 'array' or jsonb_typeof(p_value->'external_links') is distinct from 'array' then raise exception 'Invalid saved evidence'; end if;
 if coalesce((p_value->>'no_video')::boolean,true) or jsonb_array_length(p_value->'links')=0 then raise exception 'Video evidence is required before submitting for the driver'; end if;
 c.data=jsonb_set(c.data,'{defence}',(c.data->'defence')||jsonb_build_object('links',p_value->'links','external_links',p_value->'external_links','clips',p_value->'clips','no_video',false,'locked',true,'submitted_by',p_actor,'submitted_for',c.accused_id,'submitted_on_behalf',true,'submitted_at',now()));
 c.comments=c.comments||jsonb_build_array(jsonb_build_object('author',p_actor,'text','Leadership submitted the driver’s saved defence and evidence for review on their behalf.','at',now()));
 update public.f7r_steward_cases set data=c.data,comments=c.comments,status='discussion',revision=c.revision+1,updated_at=now() where id=c.id returning * into c;
 return c;
end;
$$;
revoke all on function public.f7r_submit_saved_defence(uuid,text,boolean,jsonb,integer) from public,anon,authenticated;
grant execute on function public.f7r_submit_saved_defence(uuid,text,boolean,jsonb,integer) to service_role;
