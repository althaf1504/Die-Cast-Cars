import "server-only";

/** The store's own public address, for links that leave the site. Vercel names the custom domain once there is one. */
export const storeAddress = (path = "/") => {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return new URL(path, host ? `https://${host}` : "http://localhost:3100").href;
};
