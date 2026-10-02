import { Redirect, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { useAuth } from '@/lib/auth';

// Development builds only: libredesk://dev-login?server=...&token=ldm_... signs the simulator in.
export default function DevLogin() {
  const { server, token } = useLocalSearchParams<{ server: string; token: string }>();
  const { adoptSession } = useAuth();
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (__DEV__ && server && token) adoptSession(server, token).finally(() => setDone(true));
    else setDone(true);
  }, [server, token, adoptSession]);
  return done ? <Redirect href="/" /> : null;
}
