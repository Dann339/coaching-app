-- ============================================================
-- Rows et tractions : comptés aussi pour les BICEPS (muscle secondaire).
-- À coller une fois dans Supabase > SQL Editor, puis « Run ».
-- Touche seulement les exercices de Dos dont le nom contient row, pull-up,
-- chin, pulldown, traction, rowing ou tirage (sauf « straight-arm » / bras tendus).
-- Tes propres exercices qui suivent ces noms sont inclus aussi.
-- ============================================================
update public.exercices
set data = jsonb_set(data, '{secondaires}', '["Biceps"]'::jsonb),
    updated_at = now()
where data->>'categorie' = 'Dos'
  and data->>'nom' ~* '(row|pull-?up|chin|pulldown|traction|rowing|tirage)'
  and data->>'nom' !~* '(straight-arm|bras tendus)';

-- Pour voir la liste des exercices concernés :
select data->>'nom' as exercice from public.exercices
where data->'secondaires' ? 'Biceps' order by 1;
