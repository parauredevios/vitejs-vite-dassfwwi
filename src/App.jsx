import { useState, useEffect } from 'react';
import { db } from './firebase';
import { ref, set, onValue, update, get } from 'firebase/database';
import { THEMES_QUESTIONS } from './questions';

export default function App() {
  const [pseudo, setPseudo] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [joinCode, setJoinCode] = useState('');
  
  const [selectedTheme, setSelectedTheme] = useState('trash');
  const [selectedTimer, setSelectedTimer] = useState(10);

  const [roomData, setRoomData] = useState(null);
  const [playerRole, setPlayerRole] = useState(null); 
  const [timeLeft, setTimeLeft] = useState(10);

  // 1. CRÉER UN SALON
  const createRoom = async () => {
    if (!pseudo) return alert("Mets un pseudo !");
    
    try {
      const code = Math.random().toString(36).substring(2, 6).toUpperCase();
      const themeQuestions = THEMES_QUESTIONS[selectedTheme];
      const firstQuestion = themeQuestions[Math.floor(Math.random() * themeQuestions.length)];

      await set(ref(db, 'rooms/' + code), {
        status: 'waiting', 
        round: 1,
        settings: { theme: selectedTheme, timer: parseInt(selectedTimer) },
        question: firstQuestion,
        players: {
          host: { name: pseudo, choice: null, isReady: false, wantsNext: false },
          guest: null
        }
      });

      setRoomCode(code);
      setPlayerRole('host');
      listenToRoom(code);
    } catch (error) {
      console.error(error);
      alert("Erreur Firebase lors de la création !");
    }
  };

  // 2. REJOINDRE UN SALON
  const joinRoom = async () => {
    if (!pseudo || !joinCode) return alert("Remplis pseudo et code !");
    const code = joinCode.toUpperCase();

    try {
      const snapshot = await get(ref(db, 'rooms/' + code));
      if (snapshot.exists() && snapshot.val().status !== 'abandoned') {
        await update(ref(db, 'rooms/' + code), {
          'players/guest': { name: pseudo, choice: null, isReady: false, wantsNext: false }
        });
        setRoomCode(code);
        setPlayerRole('guest');
        listenToRoom(code);
      } else {
        alert("Salon introuvable ou fermé !");
      }
    } catch (error) {
      console.error(error);
    }
  };

  // 3. ÉCOUTER LE SALON
  const listenToRoom = (code) => {
    onValue(ref(db, 'rooms/' + code), (snapshot) => {
      const data = snapshot.val();
      if (data) {
        // --- LA NOUVELLE LOGIQUE D'ABANDON EST ICI ---
        if (data.status === 'abandoned') {
          setRoomData(prev => {
            // Si on était dans la partie (prev n'est pas null), ça veut dire qu'on a subi l'abandon
            if (prev) {
              alert("L'autre joueur a quitté le salon ! 🏃💨");
              setRoomCode('');
              setPlayerRole(null);
              setJoinCode('');
              return null;
            }
            return prev;
          });
        } else {
          setRoomData(data);
        }
      }
    });
  };

  // 4. METTRE "PRÊT"
  const handleReady = async () => {
    await update(ref(db, `rooms/${roomCode}/players/${playerRole}`), { isReady: true });
  };

  useEffect(() => {
    if (roomData?.status === 'waiting' && playerRole === 'host') {
      if (roomData.players.host?.isReady && roomData.players.guest?.isReady) {
        update(ref(db, 'rooms/' + roomCode), { status: 'playing' });
      }
    }
  }, [roomData, playerRole, roomCode]);

  // 5. VOTER
  const handleVote = async (choice) => {
    if (roomData.players[playerRole].choice || timeLeft <= 0) return; 
    await update(ref(db, `rooms/${roomCode}/players/${playerRole}`), { choice: choice });
  };

  // 6. QUESTION SUIVANTE
  const handleNext = async () => {
    if (iWantNext) return; 
    await update(ref(db, `rooms/${roomCode}/players/${playerRole}`), { wantsNext: true });
  };

  useEffect(() => {
    if (roomData?.status === 'result' && playerRole === 'host') {
      if (roomData.players.host?.wantsNext && roomData.players.guest?.wantsNext) {
        const theme = roomData.settings.theme;
        const themeQuestions = THEMES_QUESTIONS[theme];
        const newQuestion = themeQuestions[Math.floor(Math.random() * themeQuestions.length)];

        update(ref(db, 'rooms/' + roomCode), { 
          status: 'playing',
          round: roomData.round + 1,
          question: newQuestion,
          'players/host/choice': null,
          'players/host/wantsNext': false,
          'players/guest/choice': null,
          'players/guest/wantsNext': false,
        });
      }
    }
  }, [roomData, playerRole, roomCode]);

  // 7. GESTION DU CHRONO
  useEffect(() => {
    if (roomData?.status === 'playing') {
      setTimeLeft(roomData.settings.timer);
    }
  }, [roomData?.status, roomData?.round, roomData?.settings.timer]);

  useEffect(() => {
    if (roomData?.status === 'playing' && timeLeft > 0) {
      const timer = setTimeout(() => setTimeLeft(timeLeft - 1), 1000);
      return () => clearTimeout(timer);
    } else if (timeLeft === 0 && roomData?.status === 'playing' && playerRole === 'host') {
      update(ref(db, 'rooms/' + roomCode), { status: 'result' });
    }
  }, [roomData?.status, timeLeft, playerRole, roomCode]);

  useEffect(() => {
    if (roomData?.status === 'playing' && playerRole === 'host') {
      if (roomData.players.host?.choice && roomData.players.guest?.choice) {
        update(ref(db, 'rooms/' + roomCode), { status: 'result' });
      }
    }
  }, [roomData, playerRole, roomCode]);

  // 8. QUITTER LA PARTIE
  const handleQuit = async () => {
    if (window.confirm("Tu es sûr(e) de vouloir quitter la partie en cours ? 🏃💨")) {
      // 1. On prévient Firebase que le salon est fermé
      await update(ref(db, 'rooms/' + roomCode), { status: 'abandoned' });
      
      // 2. On ferme notre propre côté silencieusement
      setRoomData(null);
      setRoomCode('');
      setPlayerRole(null);
      setJoinCode('');
    }
  };

  // Variables UI
  const amIReady = roomData?.players[playerRole]?.isReady;
  const iWantNext = roomData?.players[playerRole]?.wantsNext;
  const opponentRole = playerRole === 'host' ? 'guest' : 'host';
  const opponentData = roomData?.players[opponentRole];

  // ----------------------------------------------------
  // INTERFACE UTILISATEUR
  // ----------------------------------------------------

  return (
    <div className="min-h-screen bg-pink-500 flex flex-col items-center justify-center font-mono p-4 relative">
      
      {/* BOUTON QUITTER */}
      {roomData && (
        <button 
          onClick={handleQuit} 
          className="absolute top-4 right-4 bg-white border-4 border-black text-black font-black px-4 py-2 hover:bg-red-400 hover:text-white transition-colors z-50 shadow-[4px_4px_0_0_#000]"
        >
          ❌ QUITTER
        </button>
      )}

      {/* TITRE PRINCIPAL */}
      <h1 className="text-4xl md:text-7xl font-black text-black mb-6 md:mb-10 text-center tracking-tighter" style={{ textShadow: '4px 4px 0 #fff' }}>
        TU PRÉFÈRES ?
      </h1>

      {/* --- MENU PRINCIPAL --- */}
      {!roomData && (
        <div className="bg-yellow-300 p-6 md:p-8 border-4 border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] w-full max-w-md flex flex-col gap-4">
          <input 
            type="text" 
            placeholder="TON PSEUDO..." 
            maxLength="12"
            className="w-full p-4 text-xl border-4 border-black font-black text-black uppercase placeholder-gray-500"
            value={pseudo} onChange={(e) => setPseudo(e.target.value)}
          />
          
          <div className="flex gap-2 text-sm md:text-base text-black">
            <select className="w-2/3 p-3 border-4 border-black font-black uppercase cursor-pointer bg-white" value={selectedTheme} onChange={(e) => setSelectedTheme(e.target.value)}>
              <option value="trash">🔥 Trash (+18)</option>
              <option value="sexe">😈 Sexe (+18)</option>
              <option value="argent">💸 Argent</option>
              <option value="absurde">🤪 Absurde</option>
              <option value="popculture">🍿 Pop-Culture</option>
              <option value="amour">💔 Amour</option>
            </select>
            <select className="w-1/3 p-3 border-4 border-black font-black uppercase cursor-pointer bg-white" value={selectedTimer} onChange={(e) => setSelectedTimer(e.target.value)}>
              <option value="5">5s</option>
              <option value="10">10s</option>
              <option value="20">20s</option>
              <option value="30">30s</option>
            </select>
          </div>

          <button onClick={createRoom} className="w-full bg-cyan-400 text-black font-black text-2xl py-4 border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-y-1 hover:shadow-none uppercase">
            Créer Salon
          </button>
          
          <div className="h-2 border-b-4 border-dashed border-black my-2"></div>

          <div className="flex gap-2 text-black">
            <input type="text" placeholder="CODE..." maxLength="4" className="w-1/2 p-4 text-xl border-4 border-black font-black text-center uppercase placeholder-gray-500" value={joinCode} onChange={(e) => setJoinCode(e.target.value)} />
            <button onClick={joinRoom} className="w-1/2 bg-white text-black font-black text-xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-y-1 hover:shadow-none uppercase">
              Rejoindre
            </button>
          </div>
        </div>
      )}

      {/* --- SALLE D'ATTENTE --- */}
      {roomData?.status === 'waiting' && (
        <div className="bg-white p-6 md:p-8 border-4 border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] text-center max-w-md w-full flex flex-col items-center">
          <h2 className="text-2xl font-black text-black mb-2 uppercase underline">CODE DU SALON</h2>
          <p className="text-5xl md:text-6xl font-black text-black bg-pink-300 p-4 border-4 border-black inline-block mb-6 tracking-widest uppercase shadow-[4px_4px_0_0_#000]">{roomCode}</p>
          
          <div className="flex flex-col gap-3 w-full text-lg md:text-xl font-black mb-6 text-black">
            <div className={`p-3 border-4 border-black ${roomData.players.host?.isReady ? 'bg-green-400' : 'bg-gray-200'}`}>
              👑 {roomData.players.host.name} : {roomData.players.host?.isReady ? 'PRÊT ✅' : 'ATTEND...'}
            </div>
            {opponentData ? (
              <div className={`p-3 border-4 border-black ${roomData.players.guest?.isReady ? 'bg-green-400' : 'bg-gray-200'}`}>
                👾 {roomData.players.guest.name} : {roomData.players.guest?.isReady ? 'PRÊT ✅' : 'ATTEND...'}
              </div>
            ) : (
              <div className="p-3 border-4 border-black border-dashed bg-gray-100 animate-pulse uppercase">En attente d'un adversaire...</div>
            )}
          </div>

          <button 
            onClick={handleReady} 
            disabled={amIReady || !opponentData}
            className={`w-full py-4 text-2xl font-black border-4 border-black uppercase text-black transition-all ${amIReady || !opponentData ? 'bg-gray-400 cursor-not-allowed opacity-60' : 'bg-cyan-400 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-y-1 hover:shadow-none'}`}
          >
            {amIReady ? 'EN ATTENTE...' : 'JE SUIS PRÊT !'}
          </button>
        </div>
      )}

      {/* --- ÉCRAN DE JEU --- */}
      {roomData?.status === 'playing' && (
        <div className="w-full max-w-4xl flex flex-col items-center gap-6 md:gap-8">
          
          <div className="flex justify-between w-full items-center">
            <div className="text-xl md:text-2xl font-black bg-white text-black px-6 py-3 border-4 border-black shadow-[4px_4px_0_0_#000] uppercase">
              MANCHE {roomData.round}
            </div>
            <div className={`text-4xl md:text-5xl font-black bg-white border-4 border-black shadow-[4px_4px_0_0_#000] px-6 py-2 ${timeLeft <= 3 ? 'text-red-600 animate-pulse' : 'text-black'}`}>
              ⏳ {timeLeft}
            </div>
          </div>
          
          <div className="flex flex-col md:flex-row gap-4 md:gap-6 w-full text-black">
            <button onClick={() => handleVote('A')} className={`flex-1 p-6 md:p-8 border-4 border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] hover:translate-y-2 hover:shadow-none transition-all text-xl md:text-3xl font-black text-center flex items-center justify-center min-h-[160px] md:min-h-[220px] ${roomData.players[playerRole].choice === 'A' ? 'bg-cyan-600' : 'bg-cyan-400'}`}>
              {roomData.question.A}
            </button>
            <div className="flex items-center justify-center">
              <span className="text-4xl font-black text-black" style={{ textShadow: '2px 2px 0 #fff' }}>OU</span>
            </div>
            <button onClick={() => handleVote('B')} className={`flex-1 p-6 md:p-8 border-4 border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] hover:translate-y-2 hover:shadow-none transition-all text-xl md:text-3xl font-black text-center flex items-center justify-center min-h-[160px] md:min-h-[220px] ${roomData.players[playerRole].choice === 'B' ? 'bg-yellow-500' : 'bg-yellow-300'}`}>
              {roomData.question.B}
            </button>
          </div>
          
          <div className="mt-2 text-lg md:text-xl font-black text-black bg-white px-6 py-3 border-4 border-black uppercase shadow-[4px_4px_0_0_#000]">
            Adversaire a voté : {opponentData?.choice ? "✅ OUI" : "⏳ PAS ENCORE"}
          </div>
        </div>
      )}

      {/* --- ÉCRAN DES RÉSULTATS --- */}
      {roomData?.status === 'result' && (
        <div className="bg-white p-6 md:p-10 border-4 border-black shadow-[12px_12px_0px_0px_rgba(0,0,0,1)] text-center w-full max-w-2xl transform rotate-1">
          <h2 className="text-4xl md:text-5xl font-black text-black mb-6 uppercase" style={{ textShadow: '2px 2px 0 #ec4899' }}>RÉSULTATS !</h2>
          
          <div className="flex flex-col md:flex-row gap-4 md:gap-6 justify-center mb-8 text-xl font-black text-black">
            <div className="flex-1">
              <p className="uppercase underline mb-2 text-pink-600">{roomData.players.host.name}</p>
              <p className="bg-cyan-200 p-6 border-4 border-black text-center break-words min-h-[80px] md:min-h-[120px] flex items-center justify-center shadow-[4px_4px_0_0_#000]">
                {roomData.players.host.choice ? roomData.question[roomData.players.host.choice] : '🐌 TROP LENT'}
              </p>
            </div>
            <div className="flex-1">
              <p className="uppercase underline mb-2 text-pink-600">{roomData.players.guest.name}</p>
              <p className="bg-yellow-200 p-6 border-4 border-black text-center break-words min-h-[80px] md:min-h-[120px] flex items-center justify-center shadow-[4px_4px_0_0_#000]">
                {roomData.players.guest.choice ? roomData.question[roomData.players.guest.choice] : '🐌 TROP LENT'}
              </p>
            </div>
          </div>

          <h3 className="text-3xl md:text-5xl font-black mb-8 text-black animate-bounce">
            {roomData.players.host.choice === roomData.players.guest.choice && roomData.players.host.choice !== null 
              ? "💖 SAME VIBE !" 
              : "💔 DÉSACCORD !"}
          </h3>

          <button 
            onClick={handleNext} 
            disabled={iWantNext}
            className={`w-full text-black px-8 py-4 text-2xl font-black border-4 border-black uppercase transition-all shadow-[4px_4px_0px_0px_#000] ${iWantNext ? 'bg-gray-400 cursor-not-allowed opacity-60' : 'bg-green-400 hover:translate-y-1 hover:shadow-none'}`}
          >
            {iWantNext ? "En attente..." : "SUIVANT ➔"}
          </button>
        </div>
      )}
    </div>
  );
}