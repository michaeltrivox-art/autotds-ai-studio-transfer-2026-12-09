export function createMutationGate() {
  if (process.env.AUTOTDS_PERSISTENCE?.toLowerCase() !== 'firestore') {
    return (_request, _response, next) => next();
  }

  const methods = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
  const persistentApiPrefixes = ['/api/auth/', '/api/rbac/', '/api/workspace/'];
  let queue = Promise.resolve();

  return (request, response, next) => {
    if (
      !methods.has(request.method)
      || !persistentApiPrefixes.some((prefix) => request.url?.startsWith(prefix))
    ) {
      next();
      return;
    }

    const previous = queue;
    let release;
    queue = new Promise((resolve) => {
      release = resolve;
    });

    previous.then(() => {
      response.once('finish', release);
      response.once('close', release);
      try {
        next();
      } catch (error) {
        release();
        next(error);
      }
    });
  };
}
