import { createClient } from '@supabase/supabase-js';
import { getSecret } from 'astro:env/server';
import { SUPABASE_URL, type Projet } from './supabase';

// Client avec la clé secrète : contourne RLS. À n'importer que dans du code serveur (backoffice).
// Lue à l'exécution (getSecret) et non au build : la clé n'est jamais écrite dans les fichiers générés
const secretKey = getSecret('SUPABASE_SECRET_KEY');
if (!secretKey) throw new Error('SUPABASE_SECRET_KEY doit être défini');

export const supabaseAdmin = createClient(SUPABASE_URL, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
});

export const BUCKET = 'projets';
export const IMAGE_FOLDERS = ['logo', 'visuels', 'inspirations'] as const;
export type ImageFolder = (typeof IMAGE_FOLDERS)[number];

export const dossierOf = (projet: Pick<Projet, 'id' | 'dossier'>) => projet.dossier || projet.id;

/** Fichiers d'un sous-dossier du projet, triés par nom (le site les affiche dans cet ordre). */
export async function listImages(projet: Pick<Projet, 'id' | 'dossier'>, folder: ImageFolder) {
    const { data, error } = await supabaseAdmin.storage
        .from(BUCKET)
        .list(`${dossierOf(projet)}/${folder}`, { limit: 1000, sortBy: { column: 'name', order: 'asc' } });
    if (error) throw error;
    return data.filter((f) => f.id && f.name !== '.emptyFolderPlaceholder').map((f) => f.name);
}

/** Nom de fichier sans accents ni caractères spéciaux, pour des URL propres. */
export function cleanFilename(name: string) {
    const dot = name.lastIndexOf('.');
    const [base, ext] = dot > 0 ? [name.slice(0, dot), name.slice(dot + 1)] : [name, ''];
    const slug = (s: string) =>
        s
            .normalize('NFD')
            .replace(/[̀-ͯ]/g, '')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '');
    return [slug(base) || 'image', slug(ext)].filter(Boolean).join('.');
}

/** Identifiant lisible pour un dossier (ex. « Nuits Numériques » → nuits-numeriques). */
export const slugify = (s: string) => cleanFilename(s).replace(/\./g, '-');
