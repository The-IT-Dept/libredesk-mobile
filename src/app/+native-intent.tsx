// Links into the app: Libredesk's web URLs for a conversation (for example the links in its
// notification emails, opened as universal links via support.theitdept.au's
// apple-app-site-association) go straight to that conversation.
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  try {
    const m = path.match(/\/inboxes\/[^/]+\/conversation\/([0-9a-f-]{36})/i);
    if (m) return `/conversation/${m[1]}`;
    return path;
  } catch {
    return '/';
  }
}
