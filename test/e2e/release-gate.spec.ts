import {
  GATES,
  LIVE_CHECK,
  SECRET_CATEGORIES,
  deliveryHygiene,
  evidenceCounts,
  observedGate,
  outcomeOf,
  requirementCoverage,
  scanForSecrets,
  uncheckedTasks,
  verdict,
} from '../../src/release/release-gate';
import type { Gate } from '../../src/release/release-gate';

   
                                  
  
                                                                                              
                                                                                             
                                                                                                
                                            
   

const GATE: Gate = {
  name: 'A gate',
  command: 'npm run nothing',
  expected: 'Nothing happens.',
};

describe('the release gate', () => {
  it('E2E-REL-04 tells a gate that ran, one that failed and one that never ran apart', () => {
    const passed = outcomeOf(GATE, { status: 0 });
    const failed = outcomeOf(GATE, { status: 1 });
    const notStarted = outcomeOf(GATE, { status: null });
    const broken = outcomeOf(GATE, { status: null, error: new Error('no such command') });

    console.log('the three outcomes', {
      passed: passed.outcome,
      failed: failed.outcome,
      unobserved: notStarted.outcome,
      unobservedWithAReason: broken.reason,
    });

    expect(passed.outcome).toBe('passed');
    expect(failed.outcome).toBe('failed');
    expect(notStarted.outcome).toBe('unobserved');
    expect(broken.outcome).toBe('unobserved');
    expect(broken.reason).toEqual(expect.any(String));
  });

  it('E2E-REL-04 withholds the verdict for a gate that failed and for one that never ran', () => {
    const all = GATES.map((gate) => outcomeOf(gate, { status: 0 }));

    expect(verdict(all).releasable).toBe(true);
    expect(verdict(all).withheld).toEqual([]);

    const withAFailure = [
      ...all.slice(0, -1),
      outcomeOf(GATES[GATES.length - 1] as Gate, { status: 1 }),
    ];
    const withAnUnobserved = [
      ...all.slice(0, -1),
      outcomeOf(GATES[GATES.length - 1] as Gate, { status: null }),
    ];

    console.log('the gates that withheld the verdict', {
      failed: verdict(withAFailure).withheld,
      unobserved: verdict(withAnUnobserved).withheld,
    });

    expect(verdict(withAFailure).releasable).toBe(false);
    expect(verdict(withAFailure).withheld).toHaveLength(1);
    expect(verdict(withAnUnobserved).releasable).toBe(false);
    expect(verdict(withAnUnobserved).withheld).toHaveLength(1);
  });

  it('E2E-REL-04 names the requirement no identifier of which is in the suite', () => {
    const coverage = requirementCoverage(
      [
        { id: 'REQ-ONE-001', identifiers: ['ONE-01'] },
        { id: 'REQ-ONE-002', identifiers: ['ONE-02'] },
      ],
      ['ONE-01'],
    );

    console.log('the coverage', coverage);

    expect(coverage.covered).toBe(1);
    expect(coverage.uncovered).toEqual(['REQ-ONE-002']);
  });

  it('E2E-REL-04 reports the categories it searched and never a value', () => {
    const findings = scanForSecrets(
      [{ path: 'a.txt', text: 'nothing to see here' }],
      SECRET_CATEGORIES,
    );

    console.log('the scan', findings);

    expect(findings.map((secret) => secret.name)).toEqual(
      SECRET_CATEGORIES.map((category) => category.name),
    );
    for (const secret of findings) {
      expect(secret.findings).toBe(0);
    }
  });

  it('E2E-REL-04 reports an increment with no commit and a commit with two increments', () => {
    const hygiene = deliveryHygiene(
      [
        { increment: 'CAP-001', commit: 'abc1234' },
        { increment: 'CAP-002', commit: undefined },
      ],
      [
        { hash: 'abc1234', increments: ['CAP-001'] },
        { hash: 'def5678', increments: ['CAP-002', 'CAP-003'] },
      ],
    );

    console.log('the hygiene', hygiene);

    expect(hygiene.withoutCommit).toEqual(['CAP-002']);
    expect(hygiene.withTwoIncrements).toEqual(['def5678']);
  });

  it('E2E-REL-04 reports a commit that is in no history', () => {
    const hygiene = deliveryHygiene(
      [
        { increment: 'CAP-001', commit: 'abc1234' },
        { increment: 'CAP-002', commit: 'deadbee' },
      ],
      [{ hash: 'abc1234', increments: ['CAP-001'] }],
      ['abc1234', '0123456789abcdef0123456789abcdef01234567'],
    );

    console.log('the hygiene', hygiene);

    expect(hygiene.unknownCommit).toEqual(['CAP-002']);
    expect(hygiene.withoutCommit).toEqual([]);
  });

  it('E2E-REL-04 accepts a commit that is in the documentation history', () => {
    const hygiene = deliveryHygiene(
      [{ increment: 'CAP-001', commit: 'abc1234' }],
      [{ hash: 'abc1234', increments: ['CAP-001'] }],
      ['0123456789abcdef0123456789abcdef01234567', 'abc1234'],
    );

    expect(hygiene.unknownCommit).toEqual([]);
  });

  it('E2E-REL-04 gives every gate one command and one expected outcome', () => {
    console.log(
      'the gates',
      GATES.map((gate) => gate.name),
    );

    expect(GATES.length).toBeGreaterThan(0);
    for (const gate of GATES) {
      expect(gate.command).toEqual(expect.any(String));
      expect(gate.expected).toEqual(expect.any(String));
      expect(gate.name).toEqual(expect.any(String));
    }
    expect(new Set(GATES.map((gate) => gate.command)).size).toBe(GATES.length);
  });

  it('E2E-REL-04 keeps the live provider out of the verdict', () => {
    expect(GATES.map((gate) => gate.command)).not.toContain(LIVE_CHECK.command);

    const all = GATES.map((gate) => outcomeOf(gate, { status: 0 }));
    expect(verdict(all).releasable).toBe(true);

                                                                           
    const liveFailed = outcomeOf(LIVE_CHECK, { status: 1 });
    expect(liveFailed.outcome).toBe('failed');
    expect(verdict(all).releasable).toBe(true);
  });

  it('E2E-REL-04 lets a repository check withhold the verdict', () => {
    const all = GATES.map((gate) => outcomeOf(gate, { status: 0 }));
    const passed = observedGate('A repository check', 'read a file', true);
    const failed = observedGate('A repository check', 'read a file', false, 'it disagrees');

    expect(passed.outcome).toBe('passed');
    expect(failed.outcome).toBe('failed');
    expect(failed.reason).toBe('it disagrees');
    expect(verdict([...all, passed]).releasable).toBe(true);
    expect(verdict([...all, failed]).releasable).toBe(false);
  });

  it('E2E-REL-04 reads the evidence totals and the OpenSpec tasks', () => {
    expect(evidenceCounts('| **Total** | **65** | **65** | **0** |')).toEqual({
      requirements: 65,
      verified: 65,
      pending: 0,
    });
    expect(evidenceCounts('no counting table here')).toEqual({
      requirements: 0,
      verified: 0,
      pending: 0,
    });
    expect(uncheckedTasks('- [x] one\n- [ ] two')).toBe(1);
    expect(uncheckedTasks('- [x] one')).toBe(0);
  });

  it('E2E-REL-04 does not treat a connection-string template as a secret', () => {
    const connection = SECRET_CATEGORIES.find((category) => category.name.includes('database'));
    expect(connection).toBeDefined();
    if (connection === undefined) {
      return;
    }

    const template = scanForSecrets(
      [{ path: 'a.ts', text: 'postgresql://${user}:${password}@127.0.0.1/db' }],
      [connection],
    );
    const literal = scanForSecrets(
      [{ path: 'a.ts', text: 'postgresql://user:real-password@127.0.0.1/db' }],
      [connection],
    );

    expect(template[0]?.findings).toBe(0);
    expect(literal[0]?.findings).toBe(1);
  });
});
