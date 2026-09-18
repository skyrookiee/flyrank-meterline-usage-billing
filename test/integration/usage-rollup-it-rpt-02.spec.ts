   
                                                         
  
                                                                                  
                                                                       
   

import { without } from './usage-rollup-fixtures';
import {
  startFixture,
  stopFixture,
  application,
  report,
  job,
  counts,
  storedRows,
  summedRows,
  tenant,
  events,
} from './usage-rollup-setup';

beforeAll(async () => {
  await startFixture();
}, 600_000);

afterAll(async () => {
  await stopFixture();
});

it('IT-RPT-02 states the report, the rollup and the sum of the events as the same integers', async () => {
  const owner = await tenant('Rollup Equality');
  await events(owner, 'rollup-equality', [
    { dimension: 'api_call', quantity: 1, costNano: 2_000_000 },
    { dimension: 'api_call', quantity: 1, costNano: 2_000_000 },
    { dimension: 'ai_token', quantity: 1552, costNano: 667_200 },
  ]);

  await job.body();

  const body = await report.report(owner, {});
  const stored = await storedRows(owner);
  const summed = await summedRows(owner);

  expect(stored).toHaveLength(2);
  expect(stored.map(without)).toEqual([
    { dimension: 'api_call', quantity: 2, costNano: 4_000_000 },
    { dimension: 'ai_token', quantity: 1552, costNano: 667_200 },
  ]);

  expect(body.dimensions.apiCall.used).toBe(summed.apiCall.quantity);
  expect(body.dimensions.apiCall.costNano).toBe(summed.apiCall.costNano);
  expect(body.dimensions.aiToken.used).toBe(summed.aiToken.quantity);
  expect(body.dimensions.aiToken.costNano).toBe(summed.aiToken.costNano);
  expect(body.totals.costNano).toBe(summed.totalCostNano);

  expect(stored.find((row) => row.dimension === 'api_call')?.quantity).toBe(
    body.dimensions.apiCall.used,
  );
  expect(stored.find((row) => row.dimension === 'api_call')?.costNano).toBe(
    body.dimensions.apiCall.costNano,
  );
  expect(stored.find((row) => row.dimension === 'ai_token')?.quantity).toBe(
    body.dimensions.aiToken.used,
  );
  expect(stored.find((row) => row.dimension === 'ai_token')?.costNano).toBe(
    body.dimensions.aiToken.costNano,
  );

  const storedTotal = stored.reduce((sum, row) => sum + row.costNano, 0);
  expect(storedTotal).toBe(body.totals.costNano);
});

it('IT-RPT-02 leaves the report unchanged when a rollup row is removed', async () => {
  const owner = await tenant('Rollup View');
  await events(owner, 'rollup-view', [{ dimension: 'api_call', quantity: 3, costNano: 6_000_000 }]);

  await job.body();
  const before = await report.report(owner, {});
  await application.query('DELETE FROM usage_rollups WHERE tenant_id = $1', [owner]);

  const after = await report.report(owner, {});

  expect(after.totals.costNano).toBe(before.totals.costNano);
  expect(after.dimensions.apiCall.used).toBe(before.dimensions.apiCall.used);
  expect(await storedRows(owner)).toEqual([]);
});

it('IT-RPT-02 writes nothing but the rollup rows', async () => {
  const owner = await tenant('Rollup Only');
  await events(owner, 'rollup-only', [{ dimension: 'api_call', quantity: 1, costNano: 2_000_000 }]);

  const before = await counts();
  await job.body();
  const after = await counts();

  expect(after.usage_rollups).toBeGreaterThanOrEqual(before.usage_rollups);
  expect({ ...after, usage_rollups: 0 }).toEqual({ ...before, usage_rollups: 0 });
});

it('IT-RPT-02 writes no row for a dimension the tenant never used', async () => {
  const owner = await tenant('Rollup One Dimension');
  await events(owner, 'rollup-one-dimension', [
    { dimension: 'api_call', quantity: 1, costNano: 2_000_000 },
  ]);

  await job.body();

  const stored = await storedRows(owner);
  const body = await report.report(owner, {});

  expect(stored.map((row) => row.dimension)).toEqual(['api_call']);
  expect(body.dimensions.aiToken.used).toBe(0);
  expect(body.dimensions.aiToken.costNano).toBe(0);
});
