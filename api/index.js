import { createApp, respond } from '../lib/app.js';
import { sendPush, vapidKeys } from '../lib/push.js';
import { upstash } from '../lib/redis.js';

const handle = respond(createApp({ redis: upstash, sendPush, vapidKeys }));
export default { fetch: handle };
