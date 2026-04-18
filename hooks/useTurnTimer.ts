import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { db } from '@/config/firebase';
import { doc, onSnapshot } from 'firebase/firestore';

const MAX_TURNS = 50;
const TURN_REGEN_MINUTES = 5;
const TURN_REGEN_MS = TURN_REGEN_MINUTES * 60 * 1000;

export function useTurnTimer() {
  const { user } = useAuth();
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [isRegenerating, setIsRegenerating] = useState(false);

  useEffect(() => {
    if (!user) return;

    const userRef = doc(db, 'users', user.uid);
    
    // Listen to real-time changes
    const unsubscribe = onSnapshot(userRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        const currentTurns = data.turns ?? MAX_TURNS;
        const lastUpdate = data.lastTurnUpdate ?? Date.now();

        if (currentTurns < MAX_TURNS) {
          const now = Date.now();
          const timePassed = now - lastUpdate;
          const timeRemaining = TURN_REGEN_MS - (timePassed % TURN_REGEN_MS);
          setTimeLeft(timeRemaining);
        } else {
          setTimeLeft(null);
        }
      }
    });

    return () => unsubscribe();
  }, [user]);

  // Local countdown timer
  useEffect(() => {
    if (timeLeft === null || timeLeft <= 0) return;

    const interval = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev === null) return null;
        const next = prev - 1000;
        
        // Trigger animation when timer hits 0
        if (next <= 0) {
          setIsRegenerating(true);
          setTimeout(() => setIsRegenerating(false), 1000); // Reset animation state
          return TURN_REGEN_MS; // Reset timer visually until DB syncs
        }
        return next;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [timeLeft]);

  const formatTime = (ms: number) => {
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  };

  return {
    timeLeftMs: timeLeft,
    formattedTime: timeLeft !== null ? formatTime(timeLeft) : null,
    isRegenerating
  };
}
