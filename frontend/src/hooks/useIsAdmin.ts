import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';

export function useIsAdmin() {
  const { session } = useAuth();
  const uid = session?.user.id;
  const [state, setState] = useState({ loading: true, isAdmin: false });

  useEffect(() => {
    if (!uid) return;
    let cancelled = false;
    supabase.from('profiles').select('is_admin').eq('id', uid).single()
      .then(({ data }) => {
        if (!cancelled) setState({ loading: false, isAdmin: !!data?.is_admin });
      });
    return () => { cancelled = true; };
  }, [uid]);

  return uid ? state : { loading: false, isAdmin: false };
}