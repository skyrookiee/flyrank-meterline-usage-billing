   
                                                           
  
                                                                                  
                                                                       
   

import { CATALOGUE } from './plan-catalogue-fixtures';
import { startFixture, stopFixture, migratedDatabase, readCatalogue } from './plan-catalogue-setup';

beforeAll(() => {
  startFixture();
}, 600_000);

afterAll(async () => {
  await stopFixture();
});

it('IT-SCH-04 holds exactly the two published plans, with every value as an integer', async () => {
  const client = await migratedDatabase('meterline_it_sch_04_a');

  const catalogue = await readCatalogue(client);

  expect(catalogue).toEqual(CATALOGUE.map((plan) => ({ ...plan })));

  for (const plan of catalogue) {
    for (const value of Object.values(plan)) {
      if (typeof value === 'number') {
        expect(Number.isInteger(value)).toBe(true);
      }
    }
  }

                                                                                            
  const stamped = await client.query('SELECT created_at FROM plans ORDER BY code');
  expect(stamped.rows).toHaveLength(2);
  for (const row of stamped.rows) {
    expect(row['created_at']).toBeInstanceOf(Date);
  }

  await client.close();
});
