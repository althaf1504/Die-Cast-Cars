/** Where to go after signing in. Only paths on this site are allowed. */
export const nextPath = (value: string | string[] | null | undefined) =>
  typeof value === "string" && /^\/(?![/\\])[^\s\\]*$/.test(value) ? value : "/account";
