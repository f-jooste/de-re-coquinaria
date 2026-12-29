-- Replaces a Recipe with its Categories and Tags in one transaction. The Slug never changes.
-- Security invoker (the default), so row-level security applies to the caller.
create function update_recipe(target_slug text, recipe jsonb) returns text
language plpgsql set search_path = public as $$
declare
  target_id uuid;
begin
  -- The table checks let empty arrays through (array_length of one is null).
  if jsonb_array_length(recipe->'ingredients') = 0
     or jsonb_array_length(recipe->'steps') = 0
     or jsonb_array_length(recipe->'categories') = 0 then
    raise exception 'a Recipe needs an ingredient, a step and a Category' using errcode = 'check_violation';
  end if;

  update recipes set
    title        = recipe->>'title',
    ingredients  = array(select jsonb_array_elements_text(recipe->'ingredients')),
    steps        = array(select jsonb_array_elements_text(recipe->'steps')),
    prep_minutes = (recipe->>'prep_minutes')::smallint,
    cook_minutes = (recipe->>'cook_minutes')::smallint,
    servings     = (recipe->>'servings')::smallint,
    notes        = recipe->>'notes',
    status       = recipe->>'status'
  where slug = target_slug
  returning id into target_id;

  if target_id is null then
    raise exception 'no Recipe at %', target_slug using errcode = 'no_data_found';
  end if;

  delete from recipe_categories where recipe_id = target_id;
  insert into recipe_categories (recipe_id, category_slug)
  select target_id, value from jsonb_array_elements_text(recipe->'categories');

  -- An existing Tag keeps its stored name.
  insert into tags (slug, name)
  select t->>'slug', t->>'name' from jsonb_array_elements(recipe->'tags') t
  on conflict (slug) do nothing;

  delete from recipe_tags where recipe_id = target_id;
  insert into recipe_tags (recipe_id, tag_slug)
  select target_id, t->>'slug' from jsonb_array_elements(recipe->'tags') t;

  return target_slug;
end $$;

-- Supabase grants execute to anon by default, beyond the grant to public.
revoke execute on function update_recipe(text, jsonb) from public, anon;
grant execute on function update_recipe(text, jsonb) to authenticated;
