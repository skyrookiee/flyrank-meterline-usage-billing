import { verifyClusterPassword } from '../../src/startup/cluster-password';
import type { Database } from '../../src/startup/postgres';
import { StartupRefused } from '../../src/startup/startup-refused';

   
                                                                       
  
                                                                                       
                                                                                          
                                                                                          
          
   

function databaseThat(answer: () => Promise<string>): Database {
  return { query: answer } as unknown as Database;
}

describe('the cluster password check', () => {
  it('accepts a cluster that answers with the configured password', async () => {
    const database = databaseThat(() => Promise.resolve('1'));

    await expect(verifyClusterPassword(database)).resolves.toBeUndefined();
  });

  it('names a password mismatch and its remedy', async () => {
    const database = databaseThat(() =>
      Promise.reject(
        new Error(
          'psql: error: connection to server at "127.0.0.1", port 5432 failed: FATAL:  password authentication failed for user "meterline"',
        ),
      ),
    );

    try {
      await verifyClusterPassword(database);
      throw new Error('the check should have refused');
    } catch (error) {
      expect(error).toBeInstanceOf(StartupRefused);
      const refused = error as StartupRefused;
      expect(refused.phase).toBe('database');
      expect(refused.reason).toContain('different password');
      expect(refused.remedy).toContain('docker compose down -v');
    }
  });

  it('leaves every other failure to the phase that owns it', async () => {
    const failure = new Error('psql: error: connection refused');

    await expect(verifyClusterPassword(databaseThat(() => Promise.reject(failure)))).rejects.toBe(
      failure,
    );
  });
});
