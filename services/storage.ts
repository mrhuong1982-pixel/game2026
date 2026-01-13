import { User, Question, GameConfig, DEFAULT_CONFIG } from '../types';

const API_URL = "https://script.google.com/macros/s/AKfycbwu8bufZP2_fu6i5PKSqSmx10w1k7GH2BjbKquHRYYkUc_o30j30dofVcKmiVeV3vIT2w/exec";
const CURRENT_USER_ID_KEY = 'vn_history_current_user_id';

// --- API HELPER ---
async function apiCall(action: string, payload: any = {}) {
  try {
    // FIX 'Failed to fetch': 
    // 1. credentials: 'omit' -> Ngăn trình duyệt gửi Cookies Google (nguyên nhân chính gây lỗi CORS redirect).
    // 2. redirect: 'follow' -> Tự động theo dõi chuyển hướng của Apps Script.
    // 3. Content-Type: 'text/plain' -> Tránh Preflight request (OPTIONS).
    const response = await fetch(API_URL, {
      method: 'POST',
      redirect: "follow", 
      credentials: 'omit', 
      headers: {
        "Content-Type": "text/plain;charset=utf-8", 
      },
      body: JSON.stringify({ action, payload })
    });

    if (!response.ok) {
        throw new Error(`HTTP Error: ${response.status} ${response.statusText}`);
    }

    const result = await response.json();
    
    if (result.status === 'error') {
      throw new Error(result.message);
    }
    
    return result.data;
  } catch (error) {
    console.error(`API Error [${action}]:`, error);
    // Nếu lỗi là 'Failed to fetch', thường do chưa Deploy New Version hoặc lỗi CORS
    throw error;
  }
}

// --- Config ---
export const getGameConfig = async (): Promise<GameConfig> => {
  try {
    const config = await apiCall('config.get');
    return {
        totalLevels: Number(config.totalLevels) || DEFAULT_CONFIG.totalLevels,
        questionsPerLevel: Number(config.questionsPerLevel) || DEFAULT_CONFIG.questionsPerLevel,
        passScore: Number(config.passScore) || DEFAULT_CONFIG.passScore
    };
  } catch (e) {
    console.warn("Could not fetch config, using default", e);
    return DEFAULT_CONFIG;
  }
};

export const saveGameConfig = async (config: GameConfig) => {
  console.log("Saving config to server...", config);
};

// --- Questions ---
export const getQuestions = async (): Promise<Question[]> => {
  return await apiCall('questions.list');
};

export const saveQuestions = async (questions: Question[]) => {
    console.warn("Batch save not fully optimized. Use saveQuestion single item.");
};

export const saveQuestionSingle = async (question: Question) => {
    return await apiCall('admin.save_question', question);
}

export const deleteQuestionSingle = async (id: string) => {
    return await apiCall('admin.delete_question', { id });
}

// --- Users (Admin) ---
export const getUsers = async (): Promise<User[]> => {
  return await apiCall('admin.list_users');
};

export const saveUser = async (user: User): Promise<any> => {
  return await apiCall('admin.save_user', user);
};

export const deleteUser = async (id: string): Promise<any> => {
  return await apiCall('admin.delete_user', { id });
};

// --- Auth & Session ---
export const loginUser = async (name: string, password: string, isAdmin: boolean): Promise<User> => {
    return await apiCall('players.login', { name, password, isAdmin });
}

export const registerUser = async (user: Partial<User>): Promise<User> => {
    return await apiCall('players.register', user);
}

export const saveProgress = async (userId: string, level: number, score: number, badges: string[]): Promise<User> => {
    return await apiCall('results.add', { userId, level, score, badges });
}

export const getLeaderboard = async (limit: number = 10): Promise<User[]> => {
    return await apiCall('leaderboard.top', { limit });
}

// Local Storage is ONLY used for keeping the session ID to auto-login
export const getCurrentUserId = (): string | null => {
  return localStorage.getItem(CURRENT_USER_ID_KEY);
};

export const setCurrentUserId = (id: string | null) => {
  if (id) {
    localStorage.setItem(CURRENT_USER_ID_KEY, id);
  } else {
    localStorage.removeItem(CURRENT_USER_ID_KEY);
  }
};

export const getUserById = async (id: string): Promise<User | null> => {
    const users = await getUsers();
    return users.find(u => String(u.id) === String(id)) || null;
}