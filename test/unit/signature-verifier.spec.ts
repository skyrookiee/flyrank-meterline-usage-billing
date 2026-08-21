import { SignatureVerifier } from '../../src/payments/signature-verifier';
import type { SignatureVerdict } from '../../src/payments/signature-verifier';
import { aWrongDigest, signEvent, WEBHOOK_SECRET } from '../helpers/signed-event';

   
                                                             
  
                                                                                               
                                                                                                 
                                                                                     
   

const NOW = new Date('2026-10-28T12:00:00.000Z');
const NOW_SECONDS = Math.floor(NOW.getTime() / 1000);
const BODY = '{"id":"evt_1","type":"checkout.session.completed"}';
const OTHER_SECRET = 'meterline-test-webhook-secret-value-0002';

function verifier(toleranceSeconds = 300, secret = WEBHOOK_SECRET): SignatureVerifier {
  return new SignatureVerifier(secret, toleranceSeconds, { now: () => NOW });
}

function refusalOf(verdict: SignatureVerdict): string | undefined {
  return verdict.accepted ? undefined : verdict.reason;
}

describe('the provider event signature', () => {
  describe('UT-SUB-02 the digest itself', () => {
    it('accepts a signature computed with the configured secret', () => {
      const header = signEvent(WEBHOOK_SECRET, NOW_SECONDS, BODY);

      const verdict = verifier().verify(header, Buffer.from(BODY, 'utf8'));

      expect(verdict.accepted).toBe(true);
    });

    it('refuses a signature computed with another secret', () => {
      const header = signEvent(OTHER_SECRET, NOW_SECONDS, BODY);

      const verdict = verifier().verify(header, Buffer.from(BODY, 'utf8'));

      expect(verdict.accepted).toBe(false);
      expect(refusalOf(verdict)).toBe('signature_mismatch');
    });

    it('signs over the timestamp and the body, and over nothing else', () => {
      const header = signEvent(WEBHOOK_SECRET, NOW_SECONDS, BODY);

      const verdict = verifier().verify(header, Buffer.from(`${BODY} `, 'utf8'));

      expect(refusalOf(verdict)).toBe('signature_mismatch');
    });
  });

  describe('UT-SUB-03 the four refusals', () => {
    it('refuses a request with no header', () => {
      const verdict = verifier().verify(undefined, Buffer.from(BODY, 'utf8'));

      expect(refusalOf(verdict)).toBe('missing_header');
    });

    it('refuses a header with no timestamp', () => {
      const header = `v1=${aWrongDigest()}`;

      const verdict = verifier().verify(header, Buffer.from(BODY, 'utf8'));

      expect(refusalOf(verdict)).toBe('malformed_header');
    });

    it('refuses a header whose timestamp is not an integer', () => {
      const header = `t=not-a-number,v1=${aWrongDigest()}`;

      const verdict = verifier().verify(header, Buffer.from(BODY, 'utf8'));

      expect(refusalOf(verdict)).toBe('malformed_header');
    });

    it('refuses a header whose pairs are not separated correctly', () => {
      const header = `t=${NOW_SECONDS} v1=${aWrongDigest()}`;

      const verdict = verifier().verify(header, Buffer.from(BODY, 'utf8'));

      expect(refusalOf(verdict)).toBe('malformed_header');
    });

    it('refuses a header whose signature is not a digest', () => {
      const header = `t=${NOW_SECONDS},v1=not-a-digest`;

      const verdict = verifier().verify(header, Buffer.from(BODY, 'utf8'));

      expect(refusalOf(verdict)).toBe('malformed_header');
    });

    it('refuses a body that was changed after it was signed', () => {
      const header = signEvent(WEBHOOK_SECRET, NOW_SECONDS, BODY);

      const verdict = verifier().verify(header, Buffer.from('{"id":"evt_2"}', 'utf8'));

      expect(refusalOf(verdict)).toBe('signature_mismatch');
    });

    it('refuses a body that was re-serialised, though its content is the same', () => {
      const header = signEvent(WEBHOOK_SECRET, NOW_SECONDS, BODY);
      const reserialised = '{ "id": "evt_1", "type": "checkout.session.completed" }';

      const verdict = verifier().verify(header, Buffer.from(reserialised, 'utf8'));

      expect(refusalOf(verdict)).toBe('signature_mismatch');
    });
  });

  describe('UT-SUB-09 the boundaries', () => {
    it('accepts a timestamp exactly the tolerance old', () => {
      const header = signEvent(WEBHOOK_SECRET, NOW_SECONDS - 300, BODY);

      const verdict = verifier().verify(header, Buffer.from(BODY, 'utf8'));

      expect(verdict.accepted).toBe(true);
    });

    it('refuses a timestamp one second beyond the tolerance', () => {
      const header = signEvent(WEBHOOK_SECRET, NOW_SECONDS - 301, BODY);

      const verdict = verifier().verify(header, Buffer.from(BODY, 'utf8'));

      expect(refusalOf(verdict)).toBe('out_of_tolerance');
    });

    it('accepts a timestamp exactly the tolerance in the future', () => {
      const header = signEvent(WEBHOOK_SECRET, NOW_SECONDS + 300, BODY);

      const verdict = verifier().verify(header, Buffer.from(BODY, 'utf8'));

      expect(verdict.accepted).toBe(true);
    });

    it('refuses a timestamp one second beyond the tolerance in the future', () => {
      const header = signEvent(WEBHOOK_SECRET, NOW_SECONDS + 301, BODY);

      const verdict = verifier().verify(header, Buffer.from(BODY, 'utf8'));

      expect(refusalOf(verdict)).toBe('out_of_tolerance');
    });

    it('uses the configured tolerance rather than a fixed one', () => {
      const header = signEvent(WEBHOOK_SECRET, NOW_SECONDS - 60, BODY);

      const verdict = verifier(60).verify(header, Buffer.from(BODY, 'utf8'));

      expect(verdict.accepted).toBe(true);
    });

    it('refuses a timestamp the configured tolerance does not reach', () => {
      const header = signEvent(WEBHOOK_SECRET, NOW_SECONDS - 61, BODY);

      const verdict = verifier(60).verify(header, Buffer.from(BODY, 'utf8'));

      expect(refusalOf(verdict)).toBe('out_of_tolerance');
    });

    it('accepts a header carrying the right signature beside a wrong one', () => {
      const header = `${signEvent(WEBHOOK_SECRET, NOW_SECONDS, BODY)},v1=${aWrongDigest()}`;

      const verdict = verifier().verify(header, Buffer.from(BODY, 'utf8'));

      expect(verdict.accepted).toBe(true);
    });

    it('refuses a header carrying only wrong signatures', () => {
      const header = `t=${NOW_SECONDS},v1=${aWrongDigest()},v1=${'1'.repeat(64)}`;

      const verdict = verifier().verify(header, Buffer.from(BODY, 'utf8'));

      expect(refusalOf(verdict)).toBe('signature_mismatch');
    });
  });
});
