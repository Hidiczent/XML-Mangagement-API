import { RequestHandler } from 'express';
import { env } from '../config/env';
import ipLib from 'ip';

const ENABLED = process.env.IP_GUARD_ENABLED !== 'false'; // .env: IP_GUARD_ENABLED=false เพื่อปิดการ์ด
const BYPASS = ['/health'];                                // เส้นทางที่ข้ามการ์ด

export const ipGuard: RequestHandler = (req, res, next) => {
    if (!ENABLED) {
        console.log('[IPGUARD] disabled by ENV');
        return next();
    }

    if (BYPASS.includes(req.path)) {
        console.log('[IPGUARD] bypass', req.path);
        return next();
    }

    if (!env.IP_ALLOW || env.IP_ALLOW.length === 0) {
        console.log('[IPGUARD] no allow list -> allow all');
        return next();
    }

    const raw =
        (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
        req.socket.remoteAddress ||
        '';

    let ip = raw.replace(/^::ffff:/, '');
    if (ip === '::1') ip = '127.0.0.1';

    console.log('[IPGUARD] path=', req.path, 'raw=', raw, 'norm=', ip, 'allow=', env.IP_ALLOW);

    if (ipLib.isPrivate(ip) || ip.startsWith('127.')) {
        console.log('[IPGUARD] allow private/loopback');
        return next();
    }

    const ok = env.IP_ALLOW.some(a => ipLib.isEqual(ip, a));
    if (!ok) {
        console.warn('[IPGUARD] BLOCKED', { ip, allow: env.IP_ALLOW });
        return res.status(403).json({ message: 'Forbidden IP', raw, ip, allow: env.IP_ALLOW });
    }

    console.log('[IPGUARD] allowed by list');
    next();
};
