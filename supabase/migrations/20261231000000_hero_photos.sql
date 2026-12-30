-- Hero Photos. Cropped photos are public by address; originals are not.
insert into storage.buckets (id, name, public, allowed_mime_types)
values
  ('recipe-photos', 'recipe-photos', true, array['image/jpeg']),
  ('recipe-originals', 'recipe-originals', false, array['image/jpeg']);

-- No anonymous policy: Visitors can neither list nor write, and a public bucket needs none to serve.
create policy admin_photo_files on storage.objects for all to authenticated
  using (bucket_id in ('recipe-photos', 'recipe-originals'))
  with check (bucket_id in ('recipe-photos', 'recipe-originals'));

-- hero_crop is {x, y, width, height} as fractions of the original.
alter table recipes
  add column hero_original_path text,
  add column hero_crop jsonb,
  add constraint recipes_hero_complete check (num_nulls(hero_path, hero_original_path, hero_crop) in (0, 3));

-- save_recipe and update_recipe as before, now taking the Hero Photo. Grants carry over.
create or replace function save_recipe(recipe jsonb) returns text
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
    insert into recipes (slug, title, ingredients, steps, prep_minutes, cook_minutes, servings, notes, status,
      hero_path, hero_original_path, hero_crop)
    values (
      new_slug,
      recipe->>'title',
      array(select jsonb_array_elements_text(recipe->'ingredients')),
      array(select jsonb_array_elements_text(recipe->'steps')),
      (recipe->>'prep_minutes')::smallint,
      (recipe->>'cook_minutes')::smallint,
      (recipe->>'servings')::smallint,
      recipe->>'notes',
      recipe->>'status',
      recipe->>'hero_path',
      recipe->>'hero_original_path',
      recipe->'hero_crop'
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

create or replace function update_recipe(target_slug text, recipe jsonb) returns text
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
    status       = recipe->>'status',
    -- A payload without a photo keeps the one the Recipe has.
    hero_path          = case when recipe ? 'hero_path' then recipe->>'hero_path' else hero_path end,
    hero_original_path = case when recipe ? 'hero_path' then recipe->>'hero_original_path' else hero_original_path end,
    hero_crop          = case when recipe ? 'hero_path' then recipe->'hero_crop' else hero_crop end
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
