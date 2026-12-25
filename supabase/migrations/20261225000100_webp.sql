-- Las imágenes se guardan en WebP. Las fotos anteriores en JPG se siguen viendo
-- hasta que cada persona las cambie.
update storage.buckets set allowed_mime_types = array['image/webp'] where id = 'fotos';
