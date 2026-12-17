// This deployment's own address, for links that leave the site. Vercel gives the production domain, so the links
// move to a new domain by themselves at the next deploy.
export function siteUrl(env: Record<string, string | undefined> = process.env) {
  const host = env.VERCEL_ENV === "production" ? env.VERCEL_PROJECT_PRODUCTION_URL : env.VERCEL_URL;
  return host ? `https://${host}` : "http://localhost:3000";
}
