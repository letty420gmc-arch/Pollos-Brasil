/* Public backend config (safe to ship). The Supabase publishable key is designed to be public:
 * row-level security limits what it can do. Leave supabaseUrl empty to run without the backend
 * (orders then go straight to WhatsApp without a tracking code). */
(function (root, factory) {
  const cfg = factory();
  if (typeof module === "object" && module.exports) module.exports = cfg;
  else root.BIGUER_CONFIG = cfg;
})(typeof self !== "undefined" ? self : this, function () {
  return {
    supabaseUrl: "",          // e.g. https://<project-ref>.supabase.co
    supabaseKey: "",          // publishable (anon) key
    siteUrl: "https://biguer.vercel.app",
  };
});
