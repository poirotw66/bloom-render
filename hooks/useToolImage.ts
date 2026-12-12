import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

/** Consume only the transferred File. Keep unrelated route state intact. */
export function useToolImage(accept: (file: File) => void, ready = true) {
  const location = useLocation();
  const navigate = useNavigate();
  const consumed = useRef<string | null>(null);
  useEffect(() => {
    if (!ready || consumed.current === location.key) return;
    const { toolImage, ...rest } = location.state ?? {};
    if (!(toolImage instanceof File)) return;
    consumed.current = location.key;
    accept(toolImage);
    navigate(location.pathname + location.search + location.hash, {
      replace: true,
      state: Object.keys(rest).length ? rest : null,
    });
  }, [ready, accept, location, navigate]);
}
