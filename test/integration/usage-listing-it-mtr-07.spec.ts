   
                                                          
  
                                                                                  
                                                                       
   

import { BASE } from './usage-listing-fixtures';
import type { ListingBody } from './usage-listing-fixtures';
import {
  startFixture,
  stopFixture,
  list,
  tokenFor,
  createTenant,
  recordEvents,
} from './usage-listing-setup';

beforeAll(async () => {
  await startFixture();
}, 600_000);

afterAll(async () => {
  await stopFixture();
});

it('IT-MTR-07 pages through the events without repeating one or skipping one', async () => {
  const owner = await createTenant('Listing Co');
  await recordEvents(owner, 'listing', 7, BASE);
  const token = tokenFor(owner);

  const all = await list(token, 'limit=100');
  const everything = all.body as ListingBody;

  expect(all.status).toBe(200);
  expect(everything.items).toHaveLength(7);
  expect(everything.hasMore).toBe(false);
  expect(everything.nextCursor).toBeUndefined();

  const stamps = everything.items.map((item) => item.createdAt);
  expect(stamps).toEqual([...stamps].sort().reverse());

  const seen: string[] = [];
  const pages: string[][] = [];
  let cursor: string | undefined;
  do {
    const query = cursor === undefined ? 'limit=2' : `limit=2&cursor=${encodeURIComponent(cursor)}`;
    const page = await list(token, query);
    const body = page.body as ListingBody;

    expect(page.status).toBe(200);
    expect(body.items.length).toBeLessThanOrEqual(2);
    pages.push(body.items.map((item) => item.id));
    seen.push(...body.items.map((item) => item.id));
    cursor = body.nextCursor;
  } while (cursor !== undefined);

  console.log('the pages, side by side', JSON.stringify(pages));

  expect(pages).toHaveLength(4);
  expect(seen).toEqual(everything.items.map((item) => item.id));
  expect(new Set(seen).size).toBe(7);
});
