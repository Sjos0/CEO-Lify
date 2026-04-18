import { useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { db } from '@/config/firebase';
import { doc, updateDoc, onSnapshot } from 'firebase/firestore';

const MAX_TURNS = 50;
const TURN_REGEN_MINUTES = 5;
const TURN_REGEN_MS = TURN_REGEN_MINUTES * 60 * 1000;

export function useTurns() {
  const { user } = useAuth();

  useEffect(() => {
    if (!user) return;
    
    const userRef = doc(db, 'users', user.uid);
    let currentTimeout: NodeJS.Timeout | null = null;
    
    const unsubscribe = onSnapshot(userRef, (docSnap) => {
      // Clear any previous scheduled regenerations (avoids concurrency if they buy something)
      if (currentTimeout) clearTimeout(currentTimeout);
      
      if (docSnap.exists()) {
        const data = docSnap.data();
        const currentTurns = data.turns;
        const lastUpdate = data.lastTurnUpdate;

        // Initialize if missing (for existing users or errors)
        if (currentTurns === undefined || lastUpdate === undefined) {
          updateDoc(userRef, {
            turns: MAX_TURNS,
            lastTurnUpdate: Date.now()
          });
          return;
        }

        if (currentTurns < MAX_TURNS) {
          const now = Date.now();
          const timePassed = now - lastUpdate;
          const turnsToAdd = Math.floor(timePassed / TURN_REGEN_MS);

          if (turnsToAdd > 0) {
            // Apply all overdue turns immediately
            const newTurns = Math.min(MAX_TURNS, currentTurns + turnsToAdd);
            // Advance lastTurnUpdate keeping the unspent millisecond remainder
            const newLastUpdate = lastUpdate + (turnsToAdd * TURN_REGEN_MS);

            updateDoc(userRef, {
              turns: newTurns,
              lastTurnUpdate: newLastUpdate
            });
          } else {
            // No turns earned yet. 
            // Calculate EXACTLY how many milliseconds are left for the next single turn
            const timeRemaining = TURN_REGEN_MS - (timePassed % TURN_REGEN_MS);
            
            // Schedule the database increase exactly when the local UI timer blinks 00:00!
            // We give it a +100ms safe delay so that `Date.now()` inside the backend definitively passes the 5 minute mark.
            currentTimeout = setTimeout(() => {
              updateDoc(userRef, {
                turns: Math.min(MAX_TURNS, currentTurns + 1),
                lastTurnUpdate: lastUpdate + TURN_REGEN_MS
              });
            }, timeRemaining + 100);
          }
        }
      }
    });

    return () => {
      unsubscribe();
      if (currentTimeout) clearTimeout(currentTimeout);
    };
  }, [user]);
}
