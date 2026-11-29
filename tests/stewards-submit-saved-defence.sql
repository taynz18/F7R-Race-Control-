do $test$
declare c public.f7r_steward_cases; x public.f7r_steward_cases; rejected boolean; v jsonb='{"links":["https://video.test"],"external_links":["https://video.test"],"clips":[],"no_video":false}';
begin
 insert into public.f7r_steward_routes(guild_id,id,config) values('behalf-test','test','{}');
 insert into public.f7r_steward_cases(id,number,guild_id,route_id,interaction_id,reporter_id,accused_id,data,status)
 overriding system value values('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',-1037,'behalf-test','test','behalf-test','111111111111111111','222222222222222222','{"report":{"locked":true},"defence":{"statement":"Driver original statement"}}','awaiting_defence_evidence') returning * into c;
 rejected=false;begin perform public.f7r_submit_saved_defence(c.id,'333333333333333333',false,v,0);exception when others then rejected=true;end;if not rejected then raise exception 'non-leader accepted';end if;
 rejected=false;begin perform public.f7r_submit_saved_defence(c.id,c.accused_id,true,v,0);exception when others then rejected=true;end;if not rejected then raise exception 'involved leader accepted';end if;
 rejected=false;begin perform public.f7r_submit_saved_defence(c.id,'333333333333333333',true,v,1);exception when others then rejected=true;end;if not rejected then raise exception 'stale revision accepted';end if;
 rejected=false;begin perform public.f7r_submit_saved_defence(c.id,'333333333333333333',true,'{"links":[],"external_links":[],"clips":[],"no_video":true}',0);exception when others then rejected=true;end;if not rejected then raise exception 'missing video accepted';end if;
 select * into x from public.f7r_submit_saved_defence(c.id,'333333333333333333',true,v,0);
 if x.status<>'discussion' or x.revision<>1 or x.data->'defence'->>'statement'<>'Driver original statement' or x.data->'defence'->>'submitted_by'<>'333333333333333333' or x.data->'defence'->>'submitted_for'<>c.accused_id or not (x.data->'defence'->>'locked')::boolean or jsonb_array_length(x.comments)<>1 then raise exception 'saved defence or audit incorrect';end if;
 rejected=false;begin perform public.f7r_submit_saved_defence(c.id,'333333333333333333',true,v,1);exception when others then rejected=true;end;if not rejected then raise exception 'duplicate submission accepted';end if;
 if has_function_privilege('authenticated','public.f7r_submit_saved_defence(uuid,text,boolean,jsonb,integer)','EXECUTE') then raise exception 'public access';end if;
end;
$test$;
