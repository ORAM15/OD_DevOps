import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, GoogleAuthProvider, User } from 'firebase/auth';
import { auth } from '@/src/lib/firebase';
import { useGame } from '@/src/game/state/slice';
import { GameCanvas } from '@/src/game/scene/GameCanvas';
import { GameUI } from '@/src/game/ui/GameUI';
import { LogIn, Loader2 } from 'lucide-react';

export default function GameApp() {
  const [user, setUser] = useState<User | null>(null);
  const [authResolved, setAuthResolved] = useState(false);
  const loaded = useGame((s) => s.loaded);
  const init = useGame((s) => s.init);

  useEffect(() => {
    return onAuthStateChanged(auth, async (u) => {
      setUser(u);
      setAuthResolved(true);
      if (u) await init(u.uid);
    });
  }, [init]);

  // Simulation clock: advances construction and persists completion.
  useEffect(() => {
    if (!loaded) return;
    const id = setInterval(() => useGame.getState().tick(), 1000);
    return () => clearInterval(id);
  }, [loaded]);

  const handleLogin = async () => {
    try {
      await signInWithPopup(auth, new GoogleAuthProvider());
    } catch (e) {
      console.error('Login error:', e);
    }
  };

  if (!authResolved || (user && !loaded)) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center bg-sky-deep gap-4">
        <Loader2 className="w-12 h-12 text-sky-electric animate-spin" />
        <p className="text-sky-electric font-mono text-sm tracking-[0.3em] uppercase">Booting Cluster...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="h-screen w-screen bg-sky-deep flex flex-col items-center justify-center mesh-gradient relative overflow-hidden">
        <div className="z-10 flex flex-col items-center text-center px-6">
          <div className="w-24 h-24 gemini-gradient rounded-3xl flex items-center justify-center text-5xl shadow-2xl mb-8 animate-game-float">🛰️</div>
          <h1 className="text-5xl md:text-6xl font-black text-white mb-3 uppercase tracking-tighter">
            DevOps <span className="text-sky-electric italic">Architect</span>
          </h1>
          <p className="text-slate-400 max-w-md mb-10">Build, scale, and orchestrate a living 3D infrastructure cluster.</p>
          <button
            onClick={handleLogin}
            className="flex items-center gap-3 gemini-gradient text-white px-9 py-4 rounded-2xl font-black text-lg shadow-xl active:scale-95 transition-all uppercase tracking-wide"
          >
            <LogIn className="w-6 h-6" /> Initialize Cluster Access
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen w-screen relative overflow-hidden bg-sky-deep">
      <GameCanvas />
      <GameUI />
    </div>
  );
}
