// Contact details shown in the app. The site's own URL is never hardcoded here: auth redirects use the
// current origin, and SEO tags get the production URL at build time (scripts/seo.js).
export const SUPPORT_EMAIL = 'support@mygymly.com';

/**
 * Web Push (VAPID) public key for workout reminders. Public by design: browsers use it to verify that
 * pushes come from our server. Its private half lives only in the send-reminders Edge Function secrets;
 * rotating the pair means updating both (existing subscriptions then need re-enabling).
 */
export const VAPID_PUBLIC_KEY = 'BGvbIEda6r4MUgXdfAAS01IeemGt16QJGNiqtklaxzQpn60U8CBeSzC6mg2q5smiZx4rrrFLkTkJDq3uAwDDn3E';
