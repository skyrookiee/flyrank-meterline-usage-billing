import { submissionPack } from '../../src/release/release-gate';

   
                       
  
                                                                                              
                                                                                  
   

const README = [
  '# Meterline',
  '',
  '## Architecture',
  '',
  '```mermaid',
  'flowchart TB',
  '```',
  '',
  '```text',
  'docker compose -f workspace/docker-compose.yml --project-directory workspace up -d --build',
  'docker compose -f workspace/docker-compose.yml --project-directory workspace exec app npm run seed',
  '```',
  '',
  '## Known limitations',
  '',
  'The things a reviewer should know.',
].join('\n');

const MANIFEST = [
  'name: meterline',
  'run: docker compose up -d --build',
  'seed: docker compose exec app npm run seed',
  'test: npm --prefix workspace run test:all',
  'base_url: http://localhost:32180',
  'endpoints:',
  '  - GET /v1/plans',
].join('\n');

const BUILD_LOG = [
  '# BUILDLOG',
  '',
  '## Where the assistant helped',
  '',
  '## Where the assistant was wrong',
  '',
  '## What was changed in response',
].join('\n');

describe('the submission pack', () => {
  it('E2E-REL-55 passes when the pack holds what the brief names', () => {
    const pack = submissionPack({ readme: README, manifest: MANIFEST, buildLog: BUILD_LOG });

    console.log('the mismatches', pack.mismatches);

    expect(pack.mismatches).toEqual([]);
    expect(pack.items).toBe(13);
  });

  it('E2E-REL-55 names a readme without the architecture sketch', () => {
    const pack = submissionPack({
      readme: README.replace('```mermaid', 'the diagram is a picture'),
      manifest: MANIFEST,
      buildLog: BUILD_LOG,
    });

    console.log('the mismatches', pack.mismatches);

    expect(pack.mismatches.join(' ')).toContain('architecture sketch');
  });

  it('E2E-REL-55 names a readme without the seed step', () => {
    const pack = submissionPack({
      readme: README.replace('npm run seed', 'the operator seeds it'),
      manifest: MANIFEST,
      buildLog: BUILD_LOG,
    });

    console.log('the mismatches', pack.mismatches);

    expect(pack.mismatches.join(' ')).toContain('seed command');
  });

  it('E2E-REL-55 names a manifest without the endpoints to probe', () => {
    const pack = submissionPack({
      readme: README,
      manifest: MANIFEST.replace('endpoints:', 'routes:'),
      buildLog: BUILD_LOG,
    });

    console.log('the mismatches', pack.mismatches);

    expect(pack.mismatches.join(' ')).toContain('endpoints');
  });

  it('E2E-REL-55 names a build log without the honesty sections', () => {
    const pack = submissionPack({
      readme: README,
      manifest: MANIFEST,
      buildLog: BUILD_LOG.replace('## Where the assistant was wrong', '## Notes'),
    });

    console.log('the mismatches', pack.mismatches);

    expect(pack.mismatches.join(' ')).toContain('where the assistant was wrong');
  });
});
