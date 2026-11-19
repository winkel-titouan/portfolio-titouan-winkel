import type { APIRoute } from 'astro';
import { destroySession } from '../../utils/auth';

export const POST: APIRoute = ({ cookies, redirect }) => {
    destroySession(cookies);
    return redirect('/backoffice/login');
};
