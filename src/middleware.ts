import { defineMiddleware } from 'astro:middleware';
import { isAuthenticated } from './utils/auth';

// Tout le backoffice (pages et API) est réservé à la session admin, sauf la page de connexion
export const onRequest = defineMiddleware((context, next) => {
    const { pathname } = context.url;
    const isBackoffice = pathname === '/backoffice' || pathname.startsWith('/backoffice/');
    const isApi = pathname.startsWith('/api/backoffice/');
    if (!isBackoffice && !isApi) return next();
    if (pathname === '/backoffice/login' || pathname === '/backoffice/login/') return next();

    if (!isAuthenticated(context.cookies)) {
        if (isApi) return new Response('Non autorisé', { status: 401 });
        return context.redirect('/backoffice/login');
    }
    return next();
});
