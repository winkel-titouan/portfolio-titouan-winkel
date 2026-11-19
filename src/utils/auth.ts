import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { AstroCookies } from 'astro';
import { getSecret } from 'astro:env/server';

// Variables d'environnement serveur, lues à l'exécution (getSecret) et non au build : les secrets ne sont jamais écrits dans les fichiers générés
const env = (key: string): string | undefined => getSecret(key);

const SESSION_COOKIE = 'bo_session';
const SESSION_DURATION = 60 * 60 * 24 * 7; // 7 jours, en secondes

/** Compare deux chaînes en temps constant (les empreintes ont toujours la même longueur). */
function safeEqual(a: string, b: string) {
    const hash = (s: string) => createHash('sha256').update(s).digest();
    return timingSafeEqual(hash(a), hash(b));
}

/** Clé de signature du cookie : changer le mot de passe déconnecte toutes les sessions ouvertes. */
function signingKey() {
    const secret = env('ADMIN_SESSION_SECRET') || env('SUPABASE_SECRET_KEY');
    const password = env('ADMIN_PASSWORD');
    if (!secret || !password) throw new Error('ADMIN_PASSWORD et ADMIN_SESSION_SECRET doivent être définis');
    return `${secret}:${password}`;
}

const sign = (value: string) => createHmac('sha256', signingKey()).update(value).digest('base64url');

export function checkCredentials(user: string, password: string) {
    const expectedUser = env('ADMIN_USER');
    const expectedPassword = env('ADMIN_PASSWORD');
    if (!expectedUser || !expectedPassword) return false;
    // Les deux comparaisons sont toujours faites pour ne rien révéler par le temps de réponse
    const userOk = safeEqual(user, expectedUser);
    const passwordOk = safeEqual(password, expectedPassword);
    return userOk && passwordOk;
}

export function createSession(cookies: AstroCookies) {
    const expires = String(Date.now() + SESSION_DURATION * 1000);
    cookies.set(SESSION_COOKIE, `${expires}.${sign(expires)}`, {
        httpOnly: true,
        secure: import.meta.env.PROD,
        sameSite: 'strict',
        path: '/',
        maxAge: SESSION_DURATION,
    });
}

export function destroySession(cookies: AstroCookies) {
    cookies.delete(SESSION_COOKIE, { path: '/' });
}

export function isAuthenticated(cookies: AstroCookies) {
    const value = cookies.get(SESSION_COOKIE)?.value;
    if (!value) return false;
    const [expires, signature] = value.split('.');
    if (!expires || !signature || Number(expires) < Date.now()) return false;
    try {
        return safeEqual(signature, sign(expires));
    } catch {
        return false;
    }
}
