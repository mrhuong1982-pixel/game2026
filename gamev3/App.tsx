import React, { useState, useEffect } from 'react';
import { GameView, User, Question, GameConfig, DEFAULT_CONFIG } from './types';
import { BADGES } from './constants';
import { 
  loginUser, registerUser, saveProgress, 
  getQuestions, setCurrentUserId, getCurrentUserId, 
  getGameConfig, getUserById 
} from './services/storage';
import { Login } from './components/Login';
import { Dashboard } from './components/Dashboard';
import { Game } from './components/Game';
import { AdminPanel } from './components/AdminPanel';
import { Certificate } from './components/Certificate';
import { Loader2 } from 'lucide-react';

function App() {
  const [view, setView] = useState<GameView>(GameView.LOGIN);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [currentLevel, setCurrentLevel] = useState(1);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [config, setConfig] = useState<GameConfig>(DEFAULT_CONFIG);
  
  const [isLoading, setIsLoading] = useState(true);
  const [loadingText, setLoadingText] = useState('Đang kết nối máy chủ...');

  // Initialize Data
  useEffect(() => {
    const init = async () => {
      try {
        setLoadingText('Đang tải cấu hình...');
        const [loadedConfig, loadedQuestions] = await Promise.all([
           getGameConfig(),
           getQuestions()
        ]);
        setConfig(loadedConfig);
        setQuestions(loadedQuestions);

        // Check Session
        const savedId = getCurrentUserId();
        if (savedId) {
          setLoadingText('Đang khôi phục phiên đăng nhập...');
          try {
             const user = await getUserById(savedId);
             if (user) {
               setCurrentUser(user);
               setView(user.isAdmin ? GameView.ADMIN : GameView.DASHBOARD);
             } else {
               // Session invalid
               setCurrentUserId(null);
             }
          } catch (e) {
             console.error("Session restore failed", e);
             setCurrentUserId(null);
          }
        }
      } catch (error) {
        console.error("Initialization failed", error);
        alert("Không thể kết nối đến máy chủ. Vui lòng tải lại trang.");
      } finally {
        setIsLoading(false);
      }
    };
    init();
  }, []);

  const handleLogin = async (userData: Partial<User>, isRegister: boolean) => {
    setIsLoading(true);
    setLoadingText(isRegister ? 'Đang tạo tài khoản...' : 'Đang đăng nhập...');
    try {
        let user: User;
        if (isRegister) {
            user = await registerUser(userData);
        } else {
            user = await loginUser(userData.name!, userData.password!, !!userData.isAdmin);
        }
        
        setCurrentUser(user);
        setCurrentUserId(user.id);
        setView(user.isAdmin ? GameView.ADMIN : GameView.DASHBOARD);
    } catch (error: any) {
        alert(error.message || "Có lỗi xảy ra");
    } finally {
        setIsLoading(false);
    }
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setCurrentUserId(null);
    setView(GameView.LOGIN);
  };

  const handleSelectLevel = async (level: number) => {
    setIsLoading(true);
    setLoadingText('Đang chuẩn bị dữ liệu...');
    try {
        // Refresh questions to ensure latest data
        const latestQuestions = await getQuestions();
        setQuestions(latestQuestions);
        setCurrentLevel(level);
        setView(GameView.GAME);
    } catch (e) {
        alert("Lỗi tải dữ liệu màn chơi");
    } finally {
        setIsLoading(false);
    }
  };

  const handleGameComplete = async (score: number) => {
    if (!currentUser) return;
    setIsLoading(true);
    setLoadingText('Đang lưu kết quả...');

    try {
        // Calculate potential new badges locally to show alert immediately
        const currentTotalScore = currentUser.totalScore;
        // Approximation of new score for badge calculation (backend does real math)
        // We just check if badge condition is met based on updated score logic
        
        // Call API to save
        // We pass the calculated badges list? No, backend logic for badges is tricky if we don't duplicate it.
        // Let's replicate simple badge logic here to pass to backend, OR backend calculates it.
        // The current GAS code expects 'badges' in payload. Let's calc it.
        
        const newScores = { ...currentUser.levelScores };
        if (!newScores[currentLevel] || score > newScores[currentLevel]) {
           newScores[currentLevel] = score;
        }
        const newTotalScore = (Object.values(newScores) as number[]).reduce((a, b) => a + b, 0);
        
        const newBadges = [...currentUser.badges];
        let newBadgeEarned = false;
        BADGES.forEach(badge => {
          if (!newBadges.includes(badge.id) && badge.condition(newTotalScore)) {
            newBadges.push(badge.id);
            alert(`🎉 Chúc mừng! Bạn nhận được huy hiệu: ${badge.name}`);
            newBadgeEarned = true;
          }
        });

        const updatedUser = await saveProgress(currentUser.id, currentLevel, score, newBadges);
        setCurrentUser(updatedUser);

        // Check completion
        const allPassed = Array.from({length: config.totalLevels}, (_, i) => i + 1)
           .every(lvl => (updatedUser.levelScores[lvl] || 0) > config.passScore);

        if (allPassed && currentLevel === config.totalLevels && score > config.passScore) {
           setView(GameView.CERTIFICATE);
        } else {
           setView(GameView.DASHBOARD);
        }

    } catch (error) {
        console.error(error);
        alert("Lỗi lưu kết quả. Vui lòng thử lại.");
        setView(GameView.DASHBOARD); // Fallback
    } finally {
        setIsLoading(false);
    }
  };

  // --- RENDERING ---

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-amber-50">
         <Loader2 className="w-16 h-16 text-primary animate-spin mb-4" />
         <p className="text-xl font-display text-primary animate-pulse">{loadingText}</p>
      </div>
    );
  }

  if (view === GameView.LOGIN) {
    return <Login onLogin={handleLogin} />;
  }

  if (view === GameView.ADMIN) {
    return <AdminPanel onBack={async () => {
        setIsLoading(true);
        // Refresh config
        const cfg = await getGameConfig();
        setConfig(cfg);
        setIsLoading(false);
        setView(GameView.DASHBOARD);
    }} />;
  }

  if (view === GameView.GAME && currentUser) {
    return (
      <div className="min-h-screen py-8 px-4">
        <Game 
          level={currentLevel} 
          questions={questions} 
          onComplete={handleGameComplete}
          onBack={() => setView(GameView.DASHBOARD)}
          config={config}
        />
      </div>
    );
  }

  if (view === GameView.CERTIFICATE && currentUser) {
    return (
      <Certificate 
        user={currentUser} 
        onBack={() => setView(GameView.DASHBOARD)} 
      />
    );
  }

  if (view === GameView.DASHBOARD && currentUser) {
    return (
      <div className="min-h-screen py-8">
         <header className="text-center mb-8">
            <h1 className="text-4xl font-display font-bold text-primary">Sử Việt Tranh Tài</h1>
         </header>
         <Dashboard 
           currentUser={currentUser} 
           onSelectLevel={handleSelectLevel} 
           onLogout={handleLogout}
           onAdmin={currentUser.isAdmin ? () => setView(GameView.ADMIN) : undefined}
           config={config}
           onViewCertificate={() => setView(GameView.CERTIFICATE)}
         />
      </div>
    );
  }

  return <div>Error State</div>;
}

export default App;