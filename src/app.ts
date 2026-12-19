import Fastify from 'fastify';
import cors from '@fastify/cors';
import { DatabaseSync } from 'node:sqlite';

const text = { type: 'string', minLength: 1, maxLength: 500, pattern: '\\S' };
const fields = { title: text, description: text, place: text };
const body = { type: 'object', properties: fields, additionalProperties: false };
type Item = { title: string; description: string; place: string };
type Id = { id: number };
const params = { type: 'object', properties: { id: { type: 'integer' } } };

export function buildApp(dbPath = ':memory:') {
  const app = Fastify();
  const db = new DatabaseSync(dbPath);
  db.exec(`CREATE TABLE IF NOT EXISTS items (
    id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, description TEXT NOT NULL,
    place TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'found', owner TEXT, createdAt TEXT NOT NULL)`);
  const find = (id: number) => db.prepare('SELECT * FROM items WHERE id = ?').get(id);
  const missing = { message: 'Item not found' };

  app.register(cors, { origin: true, methods: ['GET', 'POST', 'PATCH', 'DELETE'] });
  app.addHook('onClose', async () => db.close());

  app.get('/health', async () => ({ status: 'ok' }));

  app.get<{ Querystring: { q?: string; status?: string } }>('/items', {
    schema: { querystring: { type: 'object', properties: { q: { type: 'string' }, status: { enum: ['found', 'returned'] } } } },
  }, async ({ query }) => {
    const q = (query.q ?? '').toLowerCase();
    // фильтр в JS: LOWER в SQLite не работает с кириллицей
    return db.prepare('SELECT * FROM items ORDER BY id DESC').all().filter((i) =>
      (!query.status || i.status === query.status) &&
      `${i.title} ${i.description} ${i.place}`.toLowerCase().includes(q));
  });

  app.get<{ Params: Id }>('/items/:id', { schema: { params } }, async (req, reply) =>
    find(req.params.id) ?? reply.code(404).send(missing));

  app.post<{ Body: Item }>('/items', { schema: { body: { ...body, required: Object.keys(fields) } } }, async (req, reply) => {
    const { title, description, place } = req.body;
    const { lastInsertRowid } = db.prepare('INSERT INTO items (title, description, place, createdAt) VALUES (?, ?, ?, ?)')
      .run(title, description, place, new Date().toISOString());
    return reply.code(201).send(find(Number(lastInsertRowid)));
  });

  app.patch<{ Params: Id; Body: Partial<Item> }>('/items/:id', { schema: { params, body: { ...body, minProperties: 1 } } }, async (req, reply) => {
    const old = find(req.params.id);
    if (!old) return reply.code(404).send(missing);
    const next = { ...old, ...req.body } as Item;
    db.prepare('UPDATE items SET title = ?, description = ?, place = ? WHERE id = ?')
      .run(next.title, next.description, next.place, req.params.id);
    return find(req.params.id);
  });

  app.post<{ Params: Id; Body: { owner: string } }>('/items/:id/return', {
    schema: { params, body: { type: 'object', required: ['owner'], properties: { owner: text } } },
  }, async (req, reply) => {
    const item = find(req.params.id);
    if (!item) return reply.code(404).send(missing);
    if (item.status === 'returned') return reply.code(409).send({ message: 'Item already returned' });
    db.prepare("UPDATE items SET status = 'returned', owner = ? WHERE id = ?").run(req.body.owner, req.params.id);
    return find(req.params.id);
  });

  app.delete<{ Params: Id }>('/items/:id', { schema: { params } }, async (req, reply) =>
    db.prepare('DELETE FROM items WHERE id = ?').run(req.params.id).changes
      ? reply.code(204).send() : reply.code(404).send(missing));

  return app;
}
