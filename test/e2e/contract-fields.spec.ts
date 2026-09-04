import { contractFields } from '../../src/release/release-gate';

   
                                         
  
                                                                                                
                                                                     
   

const CONTRACT = [
  '### 4.1 `POST /v1/auth/register`',
  '',
  '**Request**',
  '',
  '| Field | Type | Required | Rules |',
  '|---|---|---|---|',
  '| `email` | string | yes | A valid address. |',
  '| `password` | string | yes | 12 to 200 characters. |',
  '| `tenantName` | string | yes | 2 to 120 characters. |',
  '',
  '**Response `201 Created`**',
  '',
  '| Field | Type | Required | Rules |',
  '|---|---|---|---|',
  '| `accessToken` | string | yes | The token. |',
].join('\n');

describe('the request fields the contract names', () => {
  it('E2E-REL-47 passes when the contract and the service name the same fields', () => {
    const fields = contractFields({
      contract: CONTRACT,
      fields: ['email', 'password', 'tenantName'],
    });

    console.log('the mismatches', fields.mismatches);

    expect(fields.mismatches).toEqual([]);
  });

  it('E2E-REL-47 reports a field the contract names and the service does not accept', () => {
    const fields = contractFields({ contract: CONTRACT, fields: ['email', 'password'] });

    console.log('the mismatches', fields.mismatches);

    expect(fields.mismatches.join(' ')).toContain('tenantName');
  });

  it('E2E-REL-47 reports a field the service accepts and the contract does not name', () => {
    const fields = contractFields({
      contract: CONTRACT,
      fields: ['email', 'password', 'tenantName', 'slug'],
    });

    console.log('the mismatches', fields.mismatches);

    expect(fields.mismatches.join(' ')).toContain('slug');
  });
});
