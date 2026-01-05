import { createRouter } from 'next-connect';

import authentication from 'models/authentication.js';
import authorization from 'models/authorization.js';
import cacheControl from 'models/cache-control';
import controller from 'models/controller.js';
import monetization from 'models/monetization.js';

export default createRouter()
  .use(controller.injectRequestMetadata)
  .use(controller.logRequest)
  .use(authentication.injectAnonymousOrUser)
  .get(cacheControl.noCache, authorization.canRequest('read:monetization:analytics'), getHandler)
  .handler(controller.handlerOptions);

async function getHandler(request, response) {
  const userTryingToGet = request.context.user;

  const analytics = await monetization.getAnalytics();

  const secureOutputValues = authorization.filterOutput(userTryingToGet, 'read:monetization:analytics', analytics);

  return response.status(200).json(secureOutputValues);
}
