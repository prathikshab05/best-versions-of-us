import { generateVAPIDKeys, sendNotification } from 'web-push';

export const vapidKeys = generateVAPIDKeys;
const site = process.env.VERCEL_PROJECT_PRODUCTION_URL;
export const sendPush = (sub, payload, keys) =>
  sendNotification(sub, payload, {
    TTL: 86400,
    timeout: 5000,
    vapidDetails: { subject: site ? `https://${site}` : 'https://example.com', ...keys },
  });
