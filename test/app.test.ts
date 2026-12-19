import { afterEach, beforeEach, expect, test } from 'vitest';
import { buildApp } from '../src/app.ts';

let app: ReturnType<typeof buildApp>;
beforeEach(() => { app = buildApp(); });
afterEach(() => app.close());

const item = { title: 'Зонт', description: 'Чёрный', place: 'Аудитория 5' };
const add = () => app.inject({ method: 'POST', url: '/items', payload: item });

test('создаёт и читает находку', async () => {
  expect((await add()).statusCode).toBe(201);
  expect((await app.inject('/items/1')).json()).toMatchObject({ ...item, status: 'found' });
});
test('отклоняет пустые поля', async () => {
  const res = await app.inject({ method: 'POST', url: '/items', payload: { ...item, title: '   ' } });
  expect(res.statusCode).toBe(400);
});
test('ищет и фильтрует', async () => {
  await add();
  expect((await app.inject(`/items?q=${encodeURIComponent('зонт')}`)).json()).toHaveLength(1);
  expect((await app.inject('/items?status=returned')).json()).toHaveLength(0);
});
test('изменяет находку', async () => {
  await add();
  const res = await app.inject({ method: 'PATCH', url: '/items/1', payload: { place: 'Охрана' } });
  expect(res.json()).toMatchObject({ title: 'Зонт', place: 'Охрана' });
});
test('выдаёт владельцу только один раз', async () => {
  await add();
  const give = () => app.inject({ method: 'POST', url: '/items/1/return', payload: { owner: 'Анна' } });
  expect((await give()).json().status).toBe('returned');
  expect((await give()).statusCode).toBe(409);
});
test('удаляет, затем отвечает 404', async () => {
  await add();
  expect((await app.inject({ method: 'DELETE', url: '/items/1' })).statusCode).toBe(204);
  expect((await app.inject('/items/1')).statusCode).toBe(404);
});
