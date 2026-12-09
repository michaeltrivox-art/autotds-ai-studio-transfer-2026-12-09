export function createAiExcelImportApi() {
  return async (request, response, next) => {
    if (!request.url?.startsWith('/api/ai/')) {
      next();
      return;
    }

    const route = new URL(request.url, 'http://localhost').pathname;
    if (route !== '/api/ai/map-tds-excel') {
      next();
      return;
    }

    response.statusCode = 410;
    response.setHeader('Content-Type', 'application/json; charset=utf-8');
    response.setHeader('Cache-Control', 'no-store');
    response.end(JSON.stringify({
      error: 'AI Excel mapping is disabled. Imports use source-cell mapping.',
    }));
  };
}
