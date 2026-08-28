import { staleEvidenceNotes } from '../../src/release/release-gate';

   
                                   
  
                                                                                              
                                                                                              
                                                              
   

const NOTE = '**Not demonstrated here.** ';

describe('the evidence notes', () => {
  it('E2E-REL-05 names a note that still claims something has not been built', () => {
    const stale = staleEvidenceNotes(
      [
        `${NOTE}No request is sent over HTTP, because no billable route exists yet.`,
        `${NOTE}The metering command that records it arrives with CAP-034.`,
        `${NOTE}The security sweep is CAP-065's, so it stays open until CAP-065 lands.`,
        `${NOTE}The usage report that publishes these numbers is Sprint 7's.`,
      ].join('\n'),
    );

    console.log('the stale notes', stale.length);

    expect(stale).toHaveLength(4);
  });

  it('E2E-REL-05 accepts a note that names where the remainder was demonstrated', () => {
    const stale = staleEvidenceNotes(
      [
        `${NOTE}The route arrived with CAP-035, and E2E-PRB-01 shows it.`,
        `${NOTE}The remainder is covered by E2E-SEC-02, which is what the requirement is delivered by.`,
      ].join('\n'),
    );

    console.log('the stale notes', stale.length);

    expect(stale).toEqual([]);
  });

  it('E2E-REL-05 ignores the rules the file states about itself', () => {
    const stale = staleEvidenceNotes(
      'A reviewer should treat any requirement still marked `pending` as **not demonstrated**.',
    );

    expect(stale).toEqual([]);
  });

  it('E2E-REL-05 reads a requirement row as well as a note', () => {
    const stale = staleEvidenceNotes(
      [
        '| `REQ-MTR-008` | The tenant-scoped read is proved. | The usage listing, because no route exists yet. |',
        '| `REQ-QTA-001` | The catalogue is read. | `GET /v1/plans` publishes it, and `E2E-PAY-03` shows it. |',
      ].join('\n'),
    );

    console.log('the stale rows', stale.length);

    expect(stale).toHaveLength(1);
    expect(stale[0]).toContain('no route exists yet');
  });
});
