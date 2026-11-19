import type { APIRoute } from 'astro';
import {
    BUCKET,
    IMAGE_FOLDERS,
    cleanFilename,
    dossierOf,
    listImages,
    supabaseAdmin,
    type ImageFolder,
} from '../../../utils/supabase-admin';

// Le navigateur envoie les images directement à Supabase (pas de limite de taille côté serveur).
// Cette route, protégée par le middleware, gère :
//   - action "sign"      : délivre une autorisation d'envoi à usage unique pour un fichier
//   - action "keep-only" : supprime les autres fichiers du dossier (remplacement du logo)
export const POST: APIRoute = async ({ request }) => {
    const { action, id, folder, filename } = await request.json().catch(() => ({}));
    if (typeof id !== 'string' || typeof filename !== 'string' || !IMAGE_FOLDERS.includes(folder as ImageFolder)) {
        return new Response('Requête invalide', { status: 400 });
    }

    const { data: projet, error } = await supabaseAdmin.from('projets').select('id, dossier').eq('id', id).single();
    if (error || !projet) return new Response('Projet introuvable', { status: 404 });
    const dir = `${dossierOf(projet)}/${folder}`;

    if (action === 'sign') {
        const signed = await supabaseAdmin.storage
            .from(BUCKET)
            .createSignedUploadUrl(`${dir}/${cleanFilename(filename)}`, { upsert: true });
        if (signed.error) return new Response(signed.error.message, { status: 500 });
        return Response.json({ path: signed.data.path, url: signed.data.signedUrl });
    }

    if (action === 'keep-only') {
        const others = (await listImages(projet, folder)).filter((name) => name !== filename);
        if (others.length > 0) {
            const { error: removeError } = await supabaseAdmin.storage.from(BUCKET).remove(others.map((n) => `${dir}/${n}`));
            if (removeError) return new Response(removeError.message, { status: 500 });
        }
        return Response.json({ ok: true });
    }

    return new Response('Action inconnue', { status: 400 });
};
