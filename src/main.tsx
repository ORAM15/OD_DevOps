import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import GameApp from './game/GameApp.tsx';
import './index.css';
import './game/ui/experience.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <GameApp />
  </StrictMode>,
);
