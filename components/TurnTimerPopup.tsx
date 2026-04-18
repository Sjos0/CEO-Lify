import { useState, useEffect } from 'react';
import { useTurnTimer } from '@/hooks/useTurnTimer';
import { Clock } from 'lucide-react';

interface TurnTimerPopupProps {
  turns: number;
}

export default function TurnTimerPopup({ turns }: TurnTimerPopupProps) {
  const { formattedTime, isRegenerating } = useTurnTimer();
  const [isVisible, setIsVisible] = useState(false);

  // Auto-hide after 5 seconds
  useEffect(() => {
    if (isVisible) {
      const timer = setTimeout(() => setIsVisible(false), 5000);
      return () => clearTimeout(timer);
    }
  }, [isVisible]);

  const isMaxTurns = turns >= 50;

  return (
    <div className="relative flex flex-col items-center justify-center">
      {/* The clickable area */}
      <div 
        className={`text-center px-2 transition-all duration-300 ${isRegenerating ? 'scale-110' : ''} ${!isMaxTurns ? 'cursor-pointer' : ''}`}
        onClick={() => {
          if (!isMaxTurns) setIsVisible(true);
        }}
      >
        <p className="text-gray-500 text-sm mb-1">Turnos</p>
        <p className={`font-medium text-lg transition-colors duration-300 ${isRegenerating ? 'text-[#e040fb] drop-shadow-[0_0_8px_rgba(156,39,176,0.8)]' : 'text-[#9C27B0]'}`}>
          {turns}
        </p>
      </div>

      {/* The floating popup timer */}
      {!isMaxTurns && (
        <div 
          className={`absolute bottom-[110%] left-1/2 -translate-x-1/2 bg-gray-900 text-white px-3 py-1.5 rounded-lg shadow-lg flex items-center gap-2 transition-all duration-300 pointer-events-none ${
            isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'
          }`}
        >
          <Clock size={14} className="text-[#e040fb]" />
          <span className="font-mono text-sm font-bold tracking-wider">
            {formattedTime || '00:00'}
          </span>
          
          {/* Little triangle pointing down */}
          <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-gray-900" />
        </div>
      )}
    </div>
  );
}
