/** Either a list of exact variable names or a pattern tested against each name. */
export type SecretSelector = readonly string[] | RegExp;

/** Default matcher for variables whose values must never be printed. */
export const DEFAULT_SECRET_PATTERN = /SECRET|TOKEN|KEY|PASSWORD|PASSWD|PRIVATE|CREDENTIAL/i;

export function secretMatcher(secrets: SecretSelector): (key: string) => boolean {
  if (secrets instanceof RegExp) {
    return (key) => {
      secrets.lastIndex = 0;
      return secrets.test(key);
    };
  }
  const names = new Set(secrets);
  return (key) => names.has(key);
}
