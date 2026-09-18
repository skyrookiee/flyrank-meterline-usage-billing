import { readFileSync } from 'node:fs';
import { join } from 'node:path';

   
                                                 
  
                                                                                          
                                                                                           
                                                                             
  
                                                                                         
                                                   
   

const projectRoot = join(__dirname, '..', '..');

describe("the operator's command", () => {
  it('UT-OPS-27 asks the module for the jobs', () => {
    const command = readFileSync(join(projectRoot, 'src', 'scripts', 'run-job.ts'), 'utf8');

    console.log('the command', command.slice(0, 200));

    expect(command).toContain('AppModule.forService(');
    expect(command).toContain('JOB_DEFINITIONS');
    expect(command).toContain('application.get<readonly JobDefinition[]>(JOB_DEFINITIONS)');
  });

  it('UT-OPS-27 wires no service by hand', () => {
    const command = readFileSync(join(projectRoot, 'src', 'scripts', 'run-job.ts'), 'utf8');

                                                                                        
                                                           
    for (const service of [
      'new ReadLayer(',
      'new UsageLedger(',
      'new UsageAdjustments(',
      'new RollupStore(',
      'new ReconciliationStore(',
      'new InvoiceService(',
      'new InvoiceStore(',
      'new CreditNotes(',
      'new InvoiceFinalizeJob(',
      'new RetentionSweepJob(',
      'new OutboxDispatchJob(',
      'new OutboxStore(',
    ]) {
      expect(command).not.toContain(service);
    }
  });

  it('UT-OPS-27 does not start the scheduler beside the job it was asked to run', () => {
    const command = readFileSync(join(projectRoot, 'src', 'scripts', 'run-job.ts'), 'utf8');

    expect(command).toContain('scheduler: false');
  });

  it('UT-OPS-27 runs the job through the service own runner', () => {
    const command = readFileSync(join(projectRoot, 'src', 'scripts', 'run-job.ts'), 'utf8');

    expect(command).toContain('application.get(JobRunner)');
    expect(command).toContain('runner.execute(definition.job)');
  });
});
