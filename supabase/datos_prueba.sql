-- Solo para el proyecto de PRUEBAS. Los nombres e importes son ficticios.
insert into public.categorias (nombre, descripcion, importe_mensual, beneficios) values
  ('Categoría 1', 'Afiliación básica', 5000, array['Participación en las actividades de la peña']),
  ('Categoría 2', 'Afiliación intermedia', 8000, array['Participación en las actividades de la peña','Prioridad para reservar lugar en eventos']),
  ('Categoría 3', 'Afiliación completa', 12000, array['Participación en las actividades de la peña','Prioridad para reservar lugar en eventos','Un invitado sin cargo por evento'])
on conflict (nombre) do nothing;
