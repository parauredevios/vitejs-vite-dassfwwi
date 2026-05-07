// src/Game.jsx
import { useEffect, useState } from 'react';
import { ref, onValue, update } from 'firebase/database';
import { db } from './firebase';
import { getRandomQuestion } from './questions';

export default function Game({ roomCode, isHost, pseudo, brutalBox, brutalBtn }) {
  const [room, setRoom] = useState(null);
  const role = isHost ? 'host' : 'guest';
  const opponentRole = isHost ? 'guest' : 'host';

  // Écoute de la DB en temps réel
  useEffect(() => {
    const roomRef = ref(db, `rooms/${roomCode}`);
    const unsubscribe = onValue(roomRef, (snapshot) => {
      setRoom(snapshot.val());
    });
    return () => unsubscribe();
  }, [roomCode]);

  // Gestion du chronomètre par l'hôte
  useEffect(() => {
    if (!isHost || !room || room.status !== 'playing') return;

    const timerInterval = setInterval(() => {
      const newTime = room.timer - 1;
      const roomRef = ref(db, `rooms/${roomCode}`);
      
      if (newTime <= 0) {
        update(roomRef, { timer: 0, status: 'reveal' });
        clearInterval(timerInterval);
      } else {
        update(roomRef, { timer: newTime });
      }
    }, 1000);

    // Si les deux joueurs ont répondu, on passe direct au reveal
    if (room.answers.host && room.answers.guest) {
      update(ref(db, `rooms/${roomCode}`), { status: 'reveal' });
      clearInterval(timerInterval);
    }

    return () => clearInterval(timerInterval);
  }, [isHost, room?.timer, room?.status, room?.answers]);

  const handleAnswer = (choice) => {
    if (room.answers[role] || room.status !== 'playing') return;
    update(ref(db, `rooms/${roomCode}/answers`), { [role]: choice });
  };

  const nextQuestion = () => {
    update(ref(db, `rooms/${roomCode}`), {
      status: 'playing',
      currentQuestion: getRandomQuestion(),
      timer: 10,
      answers: { host: null, guest: null }
    });
  };

  if (!room) return <div className="text-3xl font-black">Chargement...</div>;

  const myAnswer = room.answers[role];
  const oppAnswer = room.answers[opponentRole];
  const isMatch = room.answers.host === room.answers.guest && room.answers.host !== null;

  return (
    <div className="w-full max-w-4xl flex flex-col items-center gap-8">
      
      {/* Header : Joueurs et Timer */}
      <div className="w-full flex justify-between items-center bg-white p-4 border-4 border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,1)]">
        <div className="text-xl font-black bg-cyan-400 p-2 border-2 border-black">{room.host}</div>
        
        {/* Timer Pixel Art */}
        <div className="text-4xl font-black text-red-500 bg-black p-4 border-4 border-gray-600" style={{ fontFamily: "'Press Start 2P', cursive" }}>
          00:{room.timer.toString().padStart(2, '0')}
        </div>
        
        <div className="text-xl font-black bg-pink-400 p-2 border-2 border-black">{room.guest}</div>
      </div>

      {/* Zone de Jeu */}
      <div className="w-full grid grid-cols-1 md:grid-cols-2 gap-8">
        
        {/* Choix A */}
        <button 
          onClick={() => handleAnswer('a')}
          disabled={myAnswer !== null || room.status !== 'playing'}
          className={`
            ${brutalBox} p-8 text-2xl font-black transition-all
            ${myAnswer === 'a' ? 'bg-green-400 scale-105' : 'bg-white hover:bg-gray-100'}
            ${room.status === 'reveal' && oppAnswer === 'a' ? 'ring-8 ring-pink-500 ring-offset-4' : ''}
            ${myAnswer !== null && myAnswer !== 'a' ? 'opacity-50 grayscale' : ''}
          `}
        >
          {room.currentQuestion.a}
        </button>

        {/* Choix B */}
        <button 
          onClick={() => handleAnswer('b')}
          disabled={myAnswer !== null || room.status !== 'playing'}
          className={`
            ${brutalBox} p-8 text-2xl font-black transition-all
            ${myAnswer === 'b' ? 'bg-green-400 scale-105' : 'bg-white hover:bg-gray-100'}
            ${room.status === 'reveal' && oppAnswer === 'b' ? 'ring-8 ring-pink-500 ring-offset-4' : ''}
            ${myAnswer !== null && myAnswer !== 'b' ? 'opacity-50 grayscale' : ''}
          `}
        >
          {room.currentQuestion.b}
        </button>
      </div>

      {/* Feedbacks */}
      <div className="h-24 flex items-center justify-center">
        {room.status === 'playing' && oppAnswer && (
          <div className="animate-bounce bg-yellow-400 border-4 border-black p-3 font-black text-xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
            L'adversaire a choisi ! 👀
          </div>
        )}

        {room.status === 'reveal' && (
          <div className={`
            animate-pulse border-8 border-black p-6 text-5xl font-black uppercase shadow-[12px_12px_0px_0px_rgba(0,0,0,1)]
            ${isMatch ? 'bg-green-400 text-white' : 'bg-red-500 text-white'}
          `}>
            {isMatch ? '🔥 MATCH ! 🔥' : '💔 DÉSACCORD ! 💔'}
          </div>
        )}
      </div>

      {/* Contrôles Hôte */}
      {room.status === 'reveal' && isHost && (
        <button onClick={nextQuestion} className={`${brutalBtn} bg-purple-400 text-white mt-4`}>
          Question Suivante ➔
        </button>
      )}
      {room.status === 'reveal' && !isHost && (
        <p className="font-bold text-xl bg-white p-2 border-4 border-black">En attente de l'hôte...</p>
      )}
    </div>
  );
}