import { leftoverTestDatabases } from '../helpers/postgres';

   
                                                                             
  
                                                                                                 
                                                                                               
                                                                                          
                                                                                        
   

describe("the test database's leftovers", () => {
  describe('UT-CNT-07 the rule', () => {
    it('removes the database of a run that is no longer alive', () => {
      const names = ['meterline-test-postgres-4100-1'];

      expect(leftoverTestDatabases(names, () => false)).toEqual(['meterline-test-postgres-4100-1']);
    });

    it('keeps the database of a run that is still alive', () => {
      const names = ['meterline-test-postgres-4100-1'];

      expect(leftoverTestDatabases(names, () => true)).toEqual([]);
    });

    it('asks about the process the name carries', () => {
      const asked: number[] = [];

      leftoverTestDatabases(['meterline-test-postgres-4100-2'], (pid) => {
        asked.push(pid);
        return true;
      });

      expect(asked).toEqual([4100]);
    });

    it("never touches the deployment's own container", () => {
      const names = ['meterline-app-1'];

      expect(leftoverTestDatabases(names, () => false)).toEqual([]);
    });

    it('never touches a container of another project', () => {
      const names = ['beacon-app', 'beacon-postgres', 'strata-postgres'];

      expect(leftoverTestDatabases(names, () => false)).toEqual([]);
    });

    it('never touches a name that carries no process', () => {
      const names = [
        'meterline-test-postgres-',
        'meterline-test-postgres-not-a-number-1',
        'meterline-test-postgres-0-1',
      ];

      expect(leftoverTestDatabases(names, () => false)).toEqual([]);
    });
  });
});
