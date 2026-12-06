import { useCallback, useEffect, useState } from 'react';

export function useJumpScroll(dependencyKey: number) {
  const [visible, setVisible] = useState(false);
  const [atBottom, setAtBottom] = useState(false);

  const sync = useCallback(() => {
    const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    setVisible(maxScroll >= 400);
    setAtBottom(maxScroll - window.scrollY < 200);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(sync, 0);
    window.addEventListener('scroll', sync, { passive: true });
    window.addEventListener('resize', sync);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('scroll', sync);
      window.removeEventListener('resize', sync);
    };
  }, [sync, dependencyKey]);

  const jump = useCallback(() => {
    window.scrollTo({
      top: atBottom ? 0 : document.documentElement.scrollHeight,
      behavior: 'auto',
    });
    window.setTimeout(sync, 50);
  }, [atBottom, sync]);

  return { visible, atBottom, jump };
}
