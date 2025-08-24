import 'dotenv/config';

export const env = {
    PORT: Number(process.env.PORT || 5050),
    DATABASE_URL: process.env.DATABASE_URL!,
    IP_ALLOW: (process.env.IP_ALLOW || '').split(',').map(s => s.trim()).filter(Boolean),
};
