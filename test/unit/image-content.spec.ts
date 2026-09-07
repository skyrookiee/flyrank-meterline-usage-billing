import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  FORBIDDEN_IMAGE_ENTRIES,
  policyViolations,
  REQUIRED_IMAGE_ENTRIES,
} from '../../src/deployment/image-content';
import type { ImageContent } from '../../src/deployment/image-content';

const manifest = JSON.parse(readFileSync(join(__dirname, '..', '..', 'package.json'), 'utf8')) as {
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
};

const developmentDependencies = Object.keys(manifest.devDependencies);

const declaredContent: ImageContent = {
  applicationEntries: REQUIRED_IMAGE_ENTRIES,
  installedPackages: Object.keys(manifest.dependencies),
};

describe('the content policy of the published image', () => {
  it('UT-CNT-05 accepts the content the runtime stage is declared to receive', () => {
    expect(policyViolations(declaredContent, developmentDependencies)).toEqual([]);
  });

  it('UT-CNT-05 names a development dependency that reached the image', () => {
    const violations = policyViolations(
      { ...declaredContent, installedPackages: [...declaredContent.installedPackages, 'jest'] },
      developmentDependencies,
    );

    expect(violations).toEqual(['the image carries the development dependency jest']);
  });

  it('UT-CNT-05 names an environment file that reached the image', () => {
    const violations = policyViolations(
      { ...declaredContent, applicationEntries: [...declaredContent.applicationEntries, '.env'] },
      developmentDependencies,
    );

    expect(violations).toEqual(['the image carries .env']);
  });

  it('names the test assets that reached the image', () => {
    const violations = policyViolations(
      { ...declaredContent, applicationEntries: [...declaredContent.applicationEntries, 'test'] },
      developmentDependencies,
    );

    expect(violations).toEqual(['the image carries test']);
  });

  it('names the compiled output that is missing', () => {
    const violations = policyViolations(
      { applicationEntries: ['node_modules'], installedPackages: [] },
      developmentDependencies,
    );

    expect(violations).toEqual([
      'the image is missing dist',
      'the image is missing src',
      'the image is missing package.json',
      'the image is missing db',
    ]);
  });

  it('forbids the entries that carry the tests and the credentials', () => {
    expect(FORBIDDEN_IMAGE_ENTRIES).toContain('test');
    expect(FORBIDDEN_IMAGE_ENTRIES).toContain('.env');
  });

  it("requires the project's own source, so that the container holds the project", () => {
    expect(REQUIRED_IMAGE_ENTRIES).toContain('src');
    expect(FORBIDDEN_IMAGE_ENTRIES).not.toContain('src');
  });

  it('names the source that is missing', () => {
    const violations = policyViolations(
      { applicationEntries: ['node_modules'], installedPackages: [] },
      developmentDependencies,
    );

    expect(violations).toContain('the image is missing src');
  });
});
