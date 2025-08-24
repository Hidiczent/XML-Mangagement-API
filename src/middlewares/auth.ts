// src/middlewares/auth.ts
import { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';

const PUB = (process.env.JWT_PUBLIC_KEY || '').replace(/\\n/g, '\n');

export const auth: RequestHandler = (req, res, next) => {
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!token) return res.status(401).json({ message: 'no token' });
    try {
        const payload = jwt.verify(token, PUB, { algorithms: ['RS256'] }) as any;
        (req as any).user = { id: payload.sub, email: payload.email, role: payload.role };
        next();
    } catch {
        return res.status(401).json({ message: 'invalid token' });
    }
};
