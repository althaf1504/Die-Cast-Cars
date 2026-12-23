/** The customer website, which runs at its own address. */
export const storeUrl = (path = "/") => new URL(path, process.env.NEXT_PUBLIC_STORE_URL ?? "http://localhost:3000").href;
