import React from 'react';
import { X } from 'lucide-react';

interface OrchestrationPanelProps {
  onClose: () => void;
  clanName: string;
}

/**
 * Retired legacy view. The active 3D application uses the state-driven
 * Pipeline Workshop simulation in src/game/ui/OrchestrationModal.tsx.
 */
export const OrchestrationPanel: React.FC<OrchestrationPanelProps> = ({ onClose, clanName }) => (
  <div className="fixed inset-0 z-[100] grid place-items-center bg-slate-950/80 p-4" role="presentation">
    <section className="w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900 p-6 text-slate-100" role="dialog" aria-modal="true" aria-labelledby="retired-orchestration-title">
      <header className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-sky-300">Legacy reference · {clanName}</p>
          <h2 id="retired-orchestration-title" className="mt-2 text-xl font-bold">Orchestration panel retired</h2>
        </div>
        <button type="button" onClick={onClose} className="rounded-lg p-2 hover:bg-slate-800" aria-label="Close legacy panel"><X size={18}/></button>
      </header>
      <p className="mt-4 text-sm leading-relaxed text-slate-300">
        The previous panel displayed generated deployment logs and container metrics that were not connected to running services. That telemetry has been removed. Use the active 3D game's Pipeline Workshop for a clearly labelled, deterministic learning simulation.
      </p>
      <button type="button" onClick={onClose} className="mt-5 rounded-lg bg-sky-700 px-4 py-2 text-sm font-semibold hover:bg-sky-600">Close</button>
    </section>
  </div>
);
