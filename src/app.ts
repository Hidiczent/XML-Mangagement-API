// src/app.ts
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import morgan from 'morgan';
import xmlRoutes from './routes/xml.routes';
import { ipGuard } from './middlewares/ipGuard';
import { env } from './config/env';
import auditRoutes from './routes/audit.routes';

const app = express();

// บูต
console.log('[BOOT] PORT=', process.env.PORT);
console.log('[BOOT] IP_ALLOW=', env.IP_ALLOW);

// DEBUG: log ทุก request ที่เข้ามา (จะเห็นแน่ ๆ เวลา Postman ยิง)
app.use((req, _res, next) => {
  console.log(`[REQ] ${req.method} ${req.url}`);
  next();
});

// /health ต้องผ่านแน่ ๆ และมี log ชัดเจน
app.get('/health', (_req, res) => {
  console.log('[HEALTH] hit');
  res.json({ ok: true });
});

app.use(helmet());
app.use(cors({
  origin: ["http://localhost:5173", "http://127.0.0.1:5173"],
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: [
    "Content-Type",
    "Authorization",
    "X-User-Id",   // ชื่อแบบเคสบน
    "x-user-id",   // เผื่ออีกเคส
    "Cache-Control"
  ],
  credentials: true,
}));
app.use(
  express.json({
    limit: '10mb',
    type: ['application/json', 'application/*+json'],
  })
);
app.use(morgan('tiny'));

// ipGuard อยู่หลัง /health
app.use(ipGuard);

app.use('/api/xml', xmlRoutes);
app.set("etag", false);


app.use("/api/audit", (req, res, next) => {
  // กัน proxy/cdn cache
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  next();
});

app.use("/api/audit", auditRoutes);

export default app;
