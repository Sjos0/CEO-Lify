import { useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { db } from '@/lib/localdb';
import { doc, updateDoc, onSnapshot } from '@/lib/localdb';
import { MAX_TURNS, TURN_REGEN_MS, recarregarTurnos } from '@/lib/turnos';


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
          const recarga = recarregarTurnos(currentTurns, lastUpdate, now);

          if (recarga) {
            updateDoc(userRef, recarga);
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
