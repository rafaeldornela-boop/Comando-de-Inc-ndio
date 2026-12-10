import { MissionOutcome } from './types';

export interface SavedRecord {
  missionId: string;
  victories: number;
  bestTurns: number | null;
  bestIntegrityPct: number;
}

const STORAGE_KEY = 'comando_incendio_records_v1';

export function loadMissionRecord(missionId: string): SavedRecord {
  const fallback: SavedRecord = {
    missionId,
    victories: 0,
    bestTurns: null,
    bestIntegrityPct: 0,
  };
  if (typeof window === 'undefined' || !window.localStorage) return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const map = JSON.parse(raw) as Record<string, SavedRecord>;
    return map[missionId] ?? fallback;
  } catch {
    return fallback;
  }
}

export function saveMissionVictory(missionId: string, outcome: MissionOutcome): SavedRecord {
  const current = loadMissionRecord(missionId);
  if (outcome.result !== 'victory') return current;

  const updated: SavedRecord = {
    missionId,
    victories: current.victories + 1,
    bestTurns: current.bestTurns === null ? outcome.turnsTaken : Math.min(current.bestTurns, outcome.turnsTaken),
    bestIntegrityPct: Math.max(current.bestIntegrityPct, outcome.structuralIntegrityPct),
  };

  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      const map = raw ? (JSON.parse(raw) as Record<string, SavedRecord>) : {};
      map[missionId] = updated;
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    } catch {
      // Ignore storage quota errors
    }
  }

  return updated;
}
