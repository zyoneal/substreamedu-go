const MEMBER_PATHS = ['/dashboard', '/telegramBot', '/profile', '/groups', '/teacher', '/lessons', '/admin'];

/** Pages that only make sense with an account: a guest is asked to sign in first. */
export const isMemberPath = (pathname: string): boolean =>
    MEMBER_PATHS.some(path => pathname === path || pathname.startsWith(`${path}/`));
