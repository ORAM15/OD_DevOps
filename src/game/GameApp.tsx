import React, { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, GoogleAuthProvider, User } from 'firebase/auth';
import { useGame } from '@/src/game/state/slice';
import { GameCanvas } from '@/src/game/scene/GameCanvas';
import { GameUI } from '@/src/game/ui/GameUI';
import type { GameOverlay } from '@/src/game/ui/overlay';
import { LogIn, Loader2 } from 'lucide-react';

function VillageScreen() {
  const [overlay, setOverlay] = useState<GameOverlay>(null);
  return <div className="game-screen">
    <GameCanvas suppressAnnotations={overlay !== null} />
    <GameUI overlay={overlay} onOverlayChange={setOverlay} />
  </div>;
}

export default function GameApp() {
  const [user, setUser] = useState<User | null>(null);
  const [authResolved, setAuthResolved] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const initializedUser = useRef<string | null>(null);
  const demoChosen = useRef(false);
  const loaded = useGame((state) => state.loaded);
  const init = useGame((state) => state.init);
  const initDemo = useGame((state) => state.initDemo);

  useEffect(() => {
    let mounted = true;
    let unsubscribe = () => undefined;
    void import('@/src/lib/firebase').then(({ auth }) => {
      if (!mounted) return;
      unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
        if (demoChosen.current) return;
        setUser(nextUser);
        setAuthResolved(true);
        if (!nextUser) {
          initializedUser.current = null;
          return;
        }
        if (initializedUser.current === nextUser.uid) return;
        initializedUser.current = nextUser.uid;
        let timeoutId = 0;
        try {
          await Promise.race([
            init(nextUser.uid),
            new Promise<never>((_, reject) => {
              timeoutId = window.setTimeout(() => reject(new Error('Cloud save initialization timed out.')), 12000);
            }),
          ]);
          setAuthError(null);
        } catch (error) {
          console.error('Cloud game data could not be loaded; switching to local demo mode.', error);
          setAuthError('Cloud save is unavailable. Your village is running with a local device save.');
          initializedUser.current = null;
          initDemo();
        } finally {
          window.clearTimeout(timeoutId);
        }
      }, (error) => {
        console.error('Firebase authentication is unavailable.', error);
        setAuthError('Authentication is unavailable. You can continue in local demo mode.');
        setAuthResolved(true);
        setUser(null);
      });
    }).catch((error: unknown) => {
      if (!mounted) return;
      console.error('Firebase authentication could not be initialized.', error);
      setAuthError('Authentication is unavailable. You can continue in local demo mode.');
      setAuthResolved(true);
    });
    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [init, initDemo]);

  useEffect(() => {
    if (authResolved) return;
    const timer = window.setTimeout(() => {
      setAuthError('Firebase did not respond. Sign in again or continue with a local demo save.');
      setAuthResolved(true);
    }, 7000);
    return () => window.clearTimeout(timer);
  }, [authResolved]);

  useEffect(() => {
    if (!loaded) return;
    const timer = window.setInterval(() => useGame.getState().tick(), 1000);
    return () => window.clearInterval(timer);
  }, [loaded]);

  const handleLogin = async () => {
    try {
      demoChosen.current = false;
      initializedUser.current = null;
      const { auth } = await import('@/src/lib/firebase');
      await signInWithPopup(auth, new GoogleAuthProvider());
    } catch (error) {
      console.error('Login error:', error);
      setAuthError('Sign in could not complete. You can try again or play with a local save.');
    }
  };

  const handleDemo = () => {
    demoChosen.current = true;
    initializedUser.current = null;
    setUser(null);
    setAuthError(null);
    setAuthResolved(true);
    initDemo();
  };

  if (!authResolved || (user && !loaded)) {
    return (
      <div className="boot-screen">
        <Loader2 className="boot-spinner" />
        <p>Connecting to your village…</p>
      </div>
    );
  }

  if (!user && loaded) {
    return <VillageScreen />;
  }

  if (!user) {
    return (
      <main className="entry-screen">
        <section className="entry-card">
          <div className="entry-mark">CD</div>
          <h1>Clashing <span>DevTools 3D</span></h1>
          <p>Grow a village, bring your DevOps tools online, and build a stronger release pipeline.</p>
          {authError && <div className="entry-notice">{authError}</div>}
          <div className="entry-actions">
            <button onClick={handleLogin} className="entry-primary"><LogIn size={18} /> Sign in with Google</button>
            <button onClick={handleDemo} className="entry-secondary">Play local demo</button>
          </div>
          <small>Demo progress is saved on this device.</small>
        </section>
      </main>
    );
  }

  return <VillageScreen />;
}
