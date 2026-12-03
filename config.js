/* Public front-end configuration (safe to expose).
   The anon/publishable key and the VAPID PUBLIC key are designed to be public.
   Service-role key and VAPID PRIVATE key live only in Vercel env vars (server). */
window.__CRM_CONFIG = {
  SUPABASE_URL: "https://iqtwgqifqgipgzofpxmc.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlxdHdncWlmcWdpcGd6b2ZweG1jIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU2MDc5NDQsImV4cCI6MjExMTE4Mzk0NH0.X1oDDbonCaOb4dXAyJEEZ0wnupzJME0Y1NrTkeWCang",
  VAPID_PUBLIC_KEY: "BA-dFmJC8IeZ_zU_-_4WmgGioFoys3HKtl2ur85UfCJ4xTNC4kmywZuJjR7kalr3yuqMr__Bx5L74FQwpUKkpkY"
};
