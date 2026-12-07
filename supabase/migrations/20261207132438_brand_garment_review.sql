alter table public.brand_assets add column fidelity_review jsonb;

create function public.brand_review_output(
  p_workspace uuid, p_user uuid, p_asset uuid, p_action text,
  p_category text default null, p_note text default null, p_review_id uuid default null
) returns jsonb language plpgsql set search_path='' as $$
declare
  media public.brand_assets;
  review jsonb;
begin
  perform 1 from public.brand_members where workspace_id=p_workspace and user_id=p_user
    and role in ('owner','editor') for share;
  if not found then raise exception 'Editing access is required'; end if;
  select * into media from public.brand_assets where workspace_id=p_workspace and id=p_asset for update;
  if not found or media.kind not in ('image','video') then raise exception 'Generated asset unavailable'; end if;
  review := media.fidelity_review;
  if p_action='flag' then
    if p_category is null or p_category not in ('Color','Pattern or logo','Fabric or texture','Buttons, seams or zippers','Shape or fit','Other')
       or length(coalesce(p_note,''))>500 then raise exception 'Invalid garment report'; end if;
    if review->>'status'='open' then
      if review->>'category'<>p_category or review->>'note'<>coalesce(p_note,'') then raise exception 'Review changed'; end if;
    else
      review := jsonb_build_object('id',gen_random_uuid(),'status','open','category',p_category,'note',coalesce(p_note,''),'reportedAt',now());
      update public.brand_assets set approved=false,fidelity_review=review where id=media.id;
      update public.brand_campaigns set approved=false,revision=revision+1,updated_at=now()
        where workspace_id=p_workspace and approved and (
          (design->'cards') @> jsonb_build_array(jsonb_build_object('photo',p_asset))
          or (design->'videoIds') ? p_asset::text);
    end if;
    return jsonb_build_object('approved',false,'review',review);
  end if;
  if p_action not in ('approve','resolve') or p_action is null then raise exception 'Invalid garment review'; end if;
  if p_action='resolve' and (review->>'id' is null or review->>'id' is distinct from p_review_id::text) then raise exception 'Review changed'; end if;
  if review->>'status'='open' then
    if p_action<>'resolve' then raise exception 'Review the reported garment issue first'; end if;
    review := review || jsonb_build_object('status','resolved','resolvedAt',now());
  end if;
  update public.brand_assets set approved=true,fidelity_review=review where id=media.id;
  return jsonb_build_object('approved',true,'review',review);
end $$;
revoke all on function public.brand_review_output(uuid,uuid,uuid,text,text,text,uuid) from public,anon,authenticated;
grant execute on function public.brand_review_output(uuid,uuid,uuid,text,text,text,uuid) to service_role;
