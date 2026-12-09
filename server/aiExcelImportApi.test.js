import assert from 'node:assert/strict';
import test from 'node:test';
import { createAiExcelImportApi } from './aiExcelImportApi.js';

test('AI Excel mapping endpoint is disabled', async () => {
  const response = {
    statusCode: 0,
    headers: {},
    body: '',
    setHeader(name, value) {
      this.headers[name] = value;
    },
    end(body) {
      this.body = body;
    },
  };
  let continued = false;
  const middleware = createAiExcelImportApi();

  await middleware(
    { url: '/api/ai/map-tds-excel', method: 'POST' },
    response,
    () => {
      continued = true;
    },
  );

  assert.equal(response.statusCode, 410);
  assert.equal(continued, false);
  assert.deepEqual(JSON.parse(response.body), {
    error: 'AI Excel mapping is disabled. Imports use source-cell mapping.',
  });
});
