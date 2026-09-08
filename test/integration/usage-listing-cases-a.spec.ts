   
                                                          
  
                                                                                  
                                                                       
   

import { BASE, MINUTE } from './usage-listing-fixtures';
import type { ListingBody, FailureBody } from './usage-listing-fixtures';
import {
  startFixture,
  stopFixture,
  list,
  tokenFor,
  createTenant,
  recordEvents,
  recordEvent,
} from './usage-listing-setup';

beforeAll(async () => {
  await startFixture();
}, 600_000);

afterAll(async () => {
  await stopFixture();
});

it('a row written between two page requests does not move the boundary', async () => {
  const owner = await createTenant('Boundary Co');
  const recorded = await recordEvents(owner, 'boundary', 5, BASE);
  const token = tokenFor(owner);

  const firstPage = (await list(token, 'limit=2')).body as ListingBody;
  const seenFirst = firstPage.items.map((item) => item.id);
  expect(firstPage.nextCursor).toBeDefined();

                                                                                
  const inserted = await recordEvent(
    owner,
    'boundary-inserted',
    new Date(BASE.getTime() + 2.5 * MINUTE),
  );

  const secondPage = (
    await list(token, `limit=2&cursor=${encodeURIComponent(firstPage.nextCursor ?? '')}`)
  ).body as ListingBody;
  const seenSecond = secondPage.items.map((item) => item.id);

  console.log(
    'the pages around the row written between them',
    JSON.stringify([seenFirst, seenSecond]),
  );

  expect(secondPage.items[0]?.id).toBe(inserted);
  for (const id of seenFirst) {
    expect(seenSecond).not.toContain(id);
  }

  const walked: string[] = [];
  let cursor: string | undefined;
  do {
    const query = cursor === undefined ? 'limit=2' : `limit=2&cursor=${encodeURIComponent(cursor)}`;
    const page = (await list(token, query)).body as ListingBody;
    walked.push(...page.items.map((item) => item.id));
    cursor = page.nextCursor;
  } while (cursor !== undefined);

  expect(walked).toEqual([
    recorded[4],
    recorded[3],
    inserted,
    recorded[2],
    recorded[1],
    recorded[0],
  ]);
  expect(new Set(walked).size).toBe(6);
});

it("IT-MTR-08 keeps one tenant's rows out of another tenant's listing", async () => {
  const first = await createTenant('Scope One');
  const second = await createTenant('Scope Two');
  await recordEvents(first, 'scope-one', 3, new Date(BASE.getTime() + 10 * MINUTE));
  await recordEvents(second, 'scope-two', 2, new Date(BASE.getTime() + MINUTE));

  const firstToken = tokenFor(first);
  const secondToken = tokenFor(second);

  const firstPage = (await list(firstToken, 'limit=100')).body as ListingBody;
  const secondPage = (await list(secondToken, 'limit=100')).body as ListingBody;

  expect(firstPage.items).toHaveLength(3);
  expect(secondPage.items).toHaveLength(2);

  const secondIds = secondPage.items.map((item) => item.id);
  for (const item of firstPage.items) {
    expect(secondIds).not.toContain(item.id);
  }

  const cursor = (await list(firstToken, 'limit=1')).body as ListingBody;
  expect(cursor.nextCursor).toBeDefined();

  const crossed = await list(
    secondToken,
    `limit=100&cursor=${encodeURIComponent(cursor.nextCursor ?? '')}`,
  );
  const crossedBody = crossed.body as ListingBody;

  console.log("the second tenant's listing with the first tenant's cursor", crossedBody);

  expect(crossed.status).toBe(200);
  for (const item of crossedBody.items) {
    expect(secondIds).toContain(item.id);
  }

  const text = JSON.stringify(crossedBody);
  for (const item of firstPage.items) {
    expect(text).not.toContain(item.id);
    expect(text).not.toContain(item.idempotencyKey);
  }
});

it('honours the page size it is given and refuses the ones it must not', async () => {
  const owner = await createTenant('Limit Co');
  await recordEvents(owner, 'limit', 30, BASE);
  const token = tokenFor(owner);

  const absent = (await list(token)).body as ListingBody;
  expect(absent.items).toHaveLength(25);
  expect(absent.hasMore).toBe(true);
  expect(absent.nextCursor).toBeDefined();

  expect(((await list(token, 'limit=1')).body as ListingBody).items).toHaveLength(1);
  expect(((await list(token, 'limit=100')).body as ListingBody).items).toHaveLength(30);

  for (const bad of ['0', '101', 'abc', '1.5', '-1', '']) {
    const refused = await list(token, `limit=${bad}`);
    const body = refused.body as FailureBody;

    console.log(`the answer to a limit of ${bad}`, body);

    expect(refused.status).toBe(400);
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.details?.fields?.map((field) => field.field)).toContain('limit');
  }
});

it('refuses a cursor it cannot use, and discloses nothing', async () => {
  const owner = await createTenant('Cursor Co');
  await recordEvents(owner, 'cursor', 3, BASE);
  const token = tokenFor(owner);

  const broken = [
    'not a cursor at all',
    Buffer.from('{"createdAt":"2026-10-12T09:00:00.000Z"}', 'utf8').toString('base64url'),
    Buffer.from('{"id":"22222222-2222-4222-8222-222222222222"}', 'utf8').toString('base64url'),
    Buffer.from(
      '{"createdAt":"not an instant","id":"22222222-2222-4222-8222-222222222222"}',
      'utf8',
    ).toString('base64url'),
    Buffer.from(
      '{"createdAt":"2026-10-12T09:00:00.000Z","id":"not an identifier"}',
      'utf8',
    ).toString('base64url'),
  ];

  for (const bad of broken) {
    const refused = await list(token, `cursor=${encodeURIComponent(bad)}`);
    const body = refused.body as FailureBody;

    console.log('the answer to a cursor the service cannot use', body);

    expect(refused.status).toBe(400);
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.details?.fields?.map((field) => field.field)).toContain('cursor');
    expect(JSON.stringify(body)).not.toContain('2026-10-12');
  }
});
