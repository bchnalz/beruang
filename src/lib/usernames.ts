/** Lowercase letters, digits, dot, dash, underscore; starts with a letter or digit. */
export const USERNAME_PATTERN = /^[a-z0-9][a-z0-9._-]{2,31}$/;

export const normalizeUsername = (u: string) => u.trim().toLowerCase();

/** Better Auth needs a unique email; accounts without one get a placeholder. */
export const placeholderEmail = (username: string) => `${username}@pengguna.beruang.invalid`;
export const isPlaceholderEmail = (email: string) => email.endsWith("@pengguna.beruang.invalid");
