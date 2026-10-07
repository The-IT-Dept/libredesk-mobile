import { Redirect, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { useAuth } from '@/lib/auth';

// Development builds only: libredesk-dev://dev-login?server=...&token=ldm_... signs the simulator in.
export default function DevLogin() {
  const { server, token } = useLocalSearchParams<{ server: string; token: string }>();
  const { adoptSession } = useAuth();
  const usable = __DEV__ && !!server && !!token;
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (usable) adoptSession(server, token).finally(() => setDone(true));
  }, [usable, server, token, adoptSession]);
  return done || !usable ? <Redirect href="/" /> : null;
}
