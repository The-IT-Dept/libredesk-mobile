import { Redirect } from 'expo-router';

import { useAuth } from '@/lib/auth';

// Entry point: signed in goes to the inbox; otherwise sign-in, or the welcome screen on first run.
export default function Index() {
  const { user, savedServer } = useAuth();
  if (user) return <Redirect href="/mine" />;
  return <Redirect href={savedServer ? '/login' : '/welcome'} />;
}
