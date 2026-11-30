-- Crea el bucket PRIVADO "cvs" en Supabase Storage (solo para producción con STORAGE_DRIVER=supabase).
-- Ejecutar una vez en Supabase → SQL Editor. "public = false": ningún CV tiene URL pública;
-- solo el backend, con la clave service_role, puede subirlos y leerlos.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cvs', 'cvs', false, 5242880, array['application/pdf'])
on conflict (id) do update set public = false, file_size_limit = 5242880, allowed_mime_types = array['application/pdf'];
