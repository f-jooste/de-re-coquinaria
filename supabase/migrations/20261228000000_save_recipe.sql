-- Creates a Recipe with its Categories and Tags in one transaction. Security invoker (the default),
-- so row-level security applies to the caller.
create function save_recipe(recipe jsonb) returns text
language plpgsql set search_path = public as $$
declare
  base_slug text := recipe->>'slug';
  new_slug  text := base_slug;
  new_id    uuid;
  n         int := 1;
begin
  -- The table checks let empty arrays through (array_length of one is null).
  if jsonb_array_length(recipe->'ingredients') = 0
     or jsonb_array_length(recipe->'steps') = 0
     or jsonb_array_length(recipe->'categories') = 0 then
    raise exception 'a Recipe needs an ingredient, a step and a Category' using errcode = 'check_violation';
  end if;

  -- Archived Recipes still hold their slug, so they collide like any other.
  loop
    insert into recipes (slug, title, ingredients, steps, prep_minutes, cook_minutes, servings, notes, status)
    values (
      new_slug,
      recipe->>'title',
      array(select jsonb_array_elements_text(recipe->'ingredients')),
      array(select jsonb_array_elements_text(recipe->'steps')),
      (recipe->>'prep_minutes')::smallint,
      (recipe->>'cook_minutes')::smallint,
      (recipe->>'servings')::smallint,
      recipe->>'notes',
      recipe->>'status'
    )
    on conflict (slug) do nothing
    returning id into new_id;

    exit when new_id is not null;
    n := n + 1;
    new_slug := base_slug || '-' || n;
  end loop;

  insert into recipe_categories (recipe_id, category_slug)
  select new_id, value from jsonb_array_elements_text(recipe->'categories');

  -- An existing Tag keeps its stored name.
  insert into tags (slug, name)
  select t->>'slug', t->>'name' from jsonb_array_elements(recipe->'tags') t
  on conflict (slug) do nothing;

  insert into recipe_tags (recipe_id, tag_slug)
  select new_id, t->>'slug' from jsonb_array_elements(recipe->'tags') t;

  return new_slug;
end $$;

-- Supabase grants execute to anon by default, beyond the grant to public.
revoke execute on function save_recipe(jsonb) from public, anon;
grant execute on function save_recipe(jsonb) to authenticated;
