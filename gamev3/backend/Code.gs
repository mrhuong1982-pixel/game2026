/**
 * ==========================================================
 * SỬ VIỆT TRANH TÀI - BACKEND (GOOGLE APPS SCRIPT)
 * ==========================================================
 * 
 * QUAN TRỌNG: 
 * Sau khi lưu file này, bạn PHẢI thực hiện:
 * 1. Nhấn 'Deploy' -> 'Manage deployments'
 * 2. Nhấn 'Edit' (biểu tượng bút chì)
 * 3. Mục Version: Chọn 'New version' (Phiên bản mới)
 * 4. Nhấn 'Deploy' để cập nhật code cho đường dẫn /exec cũ.
 */

// --- 1. CẤU HÌNH SCHEMA ---
// Đổi tên biến để tránh xung đột với các file cũ nếu có
const DB_SCHEMA = {
  CONFIG: 'Config',
  QUESTIONS: 'Questions',
  PLAYERS: 'Players'
};

const DB_HEADERS = {
  [DB_SCHEMA.CONFIG]: ['key', 'value', 'description'],
  [DB_SCHEMA.QUESTIONS]: ['id', 'type', 'text', 'options', 'correctIndex', 'correctAnswer', 'createdAt'],
  [DB_SCHEMA.PLAYERS]: ['id', 'name', 'password', 'className', 'avatar', 'isAdmin', 'levelScores', 'badges', 'totalScore', 'parentName', 'phoneNumber', 'createdAt']
};

/**
 * ==========================================
 * 2. API ENTRY POINT (DO POST)
 * ==========================================
 */
function doPost(e) {
  const lock = LockService.getScriptLock();
  
  try {
    // Đợi tối đa 10s
    lock.tryLock(10000); 

    // Parse Input
    if (!e || !e.postData || !e.postData.contents) {
      return responseJSON({ status: 'error', message: "Empty request body" });
    }

    const requestBody = JSON.parse(e.postData.contents);
    const action = requestBody.action;
    const payload = requestBody.payload || {};
    let result = null;

    // Router
    switch (action) {
      case 'config.get':
        result = handleGetConfig();
        break;
      case 'questions.list':
        result = handleListQuestions();
        break;
      case 'admin.save_question':
        result = handleSaveQuestion(payload);
        break;
      case 'admin.delete_question':
        result = handleDeleteQuestion(payload);
        break;
      case 'players.login':
        result = handleLogin(payload);
        break;
      case 'players.register':
        result = handleRegister(payload);
        break;
      case 'admin.list_users':
        result = handleListUsers();
        break;
      case 'admin.save_user':
        result = handleSaveUser(payload);
        break;
      case 'admin.delete_user':
        result = handleDeleteUser(payload);
        break;
      case 'results.add':
        result = handleAddResult(payload);
        break;
      case 'leaderboard.top':
        result = handleGetLeaderboard(payload);
        break;
      default:
        return responseJSON({ status: 'error', message: `Unknown action: ${action}` });
    }

    return responseJSON({ status: 'success', data: result });

  } catch (error) {
    return responseJSON({ status: 'error', message: error.toString() });
  } finally {
    lock.releaseLock();
  }
}

function doGet(e) {
  return responseJSON({ status: 'active', message: 'API Ready', time: new Date() });
}

/**
 * ==========================================
 * 3. CONTROLLERS
 * ==========================================
 */

function handleGetConfig() {
  const data = getSheetData(DB_SCHEMA.CONFIG);
  const config = {};
  data.forEach(item => { config[item.key] = item.value; });
  return config;
}

function handleListQuestions() {
  return getSheetData(DB_SCHEMA.QUESTIONS);
}

function handleSaveQuestion(payload) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(DB_SCHEMA.QUESTIONS);
  const data = getSheetData(DB_SCHEMA.QUESTIONS);
  
  const rowData = {
    id: payload.id || `q_${Date.now()}`,
    type: payload.type || 'multiple-choice',
    text: payload.text,
    options: JSON.stringify(payload.options || []),
    correctIndex: payload.correctIndex,
    correctAnswer: payload.correctAnswer,
    createdAt: new Date()
  };

  const existingIndex = data.findIndex(q => String(q.id) === String(rowData.id));

  if (existingIndex >= 0) {
    const rowNum = existingIndex + 2;
    const rowValues = DB_HEADERS[DB_SCHEMA.QUESTIONS].map(header => rowData[header]);
    sheet.getRange(rowNum, 1, 1, rowValues.length).setValues([rowValues]);
  } else {
    const rowValues = DB_HEADERS[DB_SCHEMA.QUESTIONS].map(header => rowData[header]);
    sheet.appendRow(rowValues);
  }
  return rowData;
}

function handleDeleteQuestion(payload) {
  deleteRowById(DB_SCHEMA.QUESTIONS, payload.id);
  return { success: true };
}

function handleLogin(payload) {
  const users = getSheetData(DB_SCHEMA.PLAYERS);
  const user = users.find(u => 
    String(u.name).toLowerCase() === String(payload.name).toLowerCase() && 
    String(u.password) === String(payload.password)
  );
  if (!user) throw new Error("Sai tên đăng nhập hoặc mật khẩu!");
  return user;
}

function handleRegister(payload) {
  const users = getSheetData(DB_SCHEMA.PLAYERS);
  const exists = users.find(u => String(u.name).toLowerCase() === String(payload.name).toLowerCase());
  if (exists) throw new Error("Tên đăng nhập đã tồn tại!");

  const newUser = {
    id: `user_${Date.now()}`,
    name: payload.name,
    password: payload.password,
    className: payload.className || '',
    avatar: payload.avatar || '',
    isAdmin: payload.isAdmin || false,
    levelScores: JSON.stringify({}),
    badges: JSON.stringify([]),
    totalScore: 0,
    parentName: payload.parentName || '',
    phoneNumber: payload.phoneNumber || '',
    createdAt: new Date()
  };

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(DB_SCHEMA.PLAYERS);
  const rowValues = DB_HEADERS[DB_SCHEMA.PLAYERS].map(h => newUser[h]);
  sheet.appendRow(rowValues);

  return { ...newUser, levelScores: {}, badges: [] };
}

function handleListUsers() {
  return getSheetData(DB_SCHEMA.PLAYERS);
}

function handleSaveUser(payload) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(DB_SCHEMA.PLAYERS);
  const users = getSheetData(DB_SCHEMA.PLAYERS);
  
  const user = {
    ...payload,
    levelScores: typeof payload.levelScores === 'object' ? JSON.stringify(payload.levelScores) : payload.levelScores,
    badges: Array.isArray(payload.badges) ? JSON.stringify(payload.badges) : payload.badges,
    createdAt: payload.createdAt || new Date()
  };

  const existingIndex = users.findIndex(u => String(u.id) === String(user.id));
  if (existingIndex >= 0) {
    const rowNum = existingIndex + 2;
    const rowValues = DB_HEADERS[DB_SCHEMA.PLAYERS].map(h => user[h]);
    sheet.getRange(rowNum, 1, 1, rowValues.length).setValues([rowValues]);
  } else {
    const rowValues = DB_HEADERS[DB_SCHEMA.PLAYERS].map(h => user[h]);
    sheet.appendRow(rowValues);
  }
  return { success: true };
}

function handleDeleteUser(payload) {
  deleteRowById(DB_SCHEMA.PLAYERS, payload.id);
  return { success: true };
}

function handleAddResult(payload) {
  const { userId, level, score, badges } = payload;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(DB_SCHEMA.PLAYERS);
  const users = getSheetData(DB_SCHEMA.PLAYERS);
  
  const userIndex = users.findIndex(u => String(u.id) === String(userId));
  if (userIndex === -1) throw new Error("User not found");

  const user = users[userIndex];
  const currentScores = user.levelScores || {};
  if (!currentScores[level] || score > currentScores[level]) {
    currentScores[level] = score;
  }
  const totalScore = Object.values(currentScores).reduce((a, b) => Number(a) + Number(b), 0);

  user.levelScores = JSON.stringify(currentScores);
  user.badges = JSON.stringify(badges || []);
  user.totalScore = totalScore;

  const rowNum = userIndex + 2;
  const rowValues = DB_HEADERS[DB_SCHEMA.PLAYERS].map(h => user[h]);
  sheet.getRange(rowNum, 1, 1, rowValues.length).setValues([rowValues]);

  return { ...user, levelScores: currentScores, badges: badges || [] };
}

function handleGetLeaderboard(payload) {
  const limit = payload.limit || 10;
  let users = getSheetData(DB_SCHEMA.PLAYERS);
  users.sort((a, b) => b.totalScore - a.totalScore);
  return users.slice(0, limit);
}

/**
 * ==========================================
 * 4. HELPERS
 * ==========================================
 */
function responseJSON(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

function getSheetData(sheetName) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) return [];
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  const data = sheet.getRange(2, 1, lastRow - 1, sheet.getLastColumn()).getValues();

  return data.map(row => {
    const obj = {};
    headers.forEach((h, i) => {
      let v = row[i];
      if (typeof v === 'string' && (v.startsWith('{') || v.startsWith('['))) {
        try { v = JSON.parse(v); } catch (e) {}
      }
      obj[h] = v;
    });
    return obj;
  });
}

function deleteRowById(sheetName, id) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(sheetName);
  const data = sheet.getDataRange().getValues();
  const idIndex = data[0].indexOf('id');
  if (idIndex === -1) throw new Error("ID not found");

  for (let i = data.length - 1; i >= 1; i--) {
    if (String(data[i][idIndex]) === String(id)) {
      sheet.deleteRow(i + 1);
      return;
    }
  }
}

/**
 * ==========================================
 * 5. DATABASE SETUP
 * ==========================================
 */
function setupDatabase() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  
  setupSheet(ss, DB_SCHEMA.CONFIG, DB_HEADERS[DB_SCHEMA.CONFIG], [
    ['totalLevels', 6, 'Tổng số cấp độ'],
    ['questionsPerLevel', 10, 'Số câu mỗi vòng'],
    ['passScore', 5, 'Điểm đạt']
  ]);

  const questions = [
     { id: 'q1', type: 'multiple-choice', text: 'Nhà nước đầu tiên của nước ta?', options: ['Văn Lang', 'Âu Lạc', 'Vạn Xuân', 'Đại Cồ Việt'], correctIndex: 0 },
     { id: 'q2', type: 'fill-in-blank', text: 'Bác Hồ đọc tuyên ngôn độc lập năm ___', correctAnswer: '1945' }
  ];
  
  setupSheet(ss, DB_SCHEMA.QUESTIONS, DB_HEADERS[DB_SCHEMA.QUESTIONS], 
    questions.map(q => [q.id, q.type, q.text, JSON.stringify(q.options||[]), q.correctIndex??'', q.correctAnswer||'', new Date()])
  );

  const admin = ['admin_01', 'admin', 'admin', 'Admin', 'https://api.dicebear.com/7.x/avataaars/svg?seed=Felix', true, '{}', '[]', 0, 'System', '0000', new Date()];
  setupSheet(ss, DB_SCHEMA.PLAYERS, DB_HEADERS[DB_SCHEMA.PLAYERS], [admin]);

  Logger.log("Database Setup Complete");
}

function setupSheet(ss, name, headers, data) {
  let s = ss.getSheetByName(name);
  if (!s) s = ss.insertSheet(name);
  if (s.getLastRow() === 0) {
    s.appendRow(headers);
    s.getRange(1, 1, 1, headers.length).setFontWeight('bold');
    if (data && data.length) s.getRange(2, 1, data.length, data[0].length).setValues(data);
  }
}