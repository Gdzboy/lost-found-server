import { buildApp } from './app.ts';
const app = buildApp(process.env.DB_PATH ?? 'items.db');
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => app.close());
await app.listen({ host: '0.0.0.0', port: Number(process.env.PORT ?? 3000) });
console.log('Server started');
