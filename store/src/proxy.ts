export { refreshLogin as proxy } from "@shared/supabase/refresh-login";

export const config = { matcher: ["/account/:path*", "/checkout", "/order/:path*", "/login"] };
