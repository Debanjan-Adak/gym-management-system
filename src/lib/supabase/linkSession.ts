/** May a login handed over in the address (the implicit flow of password links) be taken up?
 *  Only on the password page, and never over another person who is logged in here. Not PKCE: links made on the server or
 *  opened on another device carry no code verifier, so PKCE would break them. */
export function linkVerdict(url: URL, params: Record<string, string>, keptUserId: string | null): 'take' | 'ignore' | 'other-person' {
  if (url.pathname !== '/reset-password' || !(params.access_token || params.error_description)) return 'ignore'
  if (!params.access_token || !keptUserId) return 'take'
  try {
    // Read only to compare: the server checks the token itself before it is used.
    const sub: unknown = JSON.parse(atob(params.access_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub
    return sub === keptUserId ? 'take' : 'other-person'
  } catch {
    return 'other-person'
  }
}
