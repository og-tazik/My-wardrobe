import { createClient } from 'npm:@supabase/supabase-js@2';

Deno.serve(async request => {
  const token = Deno.env.get('WARDROBE_CLEANUP_TOKEN');
  if (request.method !== 'POST' || !token || request.headers.get('Authorization') !== `Bearer ${token}`) {
    return new Response(null, { status: 403 });
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { persistSession: false } },
  );
  const { data: paths, error: claimError } = await supabase.rpc('wardrobe_claim_photo_cleanup');
  if (claimError) return new Response('Could not claim cleanup jobs', { status: 500 });
  if (!paths.length) return Response.json({ deleted: 0 });

  const { error: removeError } = await supabase.storage.from('wardrobe-photos').remove(paths);
  if (removeError) return new Response('Could not remove photos', { status: 500 });
  const { error: finishError } = await supabase.rpc('wardrobe_finish_photo_cleanup', { p_paths: paths });
  if (finishError) return new Response('Could not finish cleanup jobs', { status: 500 });
  return Response.json({ processed: paths.length });
});
