const express = require('express');
const path = require('path');
const session = require('express-session');
const fs = require('fs');

const app = express();
app.use(express.json());

const KEYS_FILE = path.join(__dirname, 'keys.json');
const MAX_DEVICES = 10; // 🎯 THAY ĐỔI SỐ LƯỢNG MÁY CHO PHÉP DÙNG CHUNG Ở ĐÂY (Ví dụ: 5 máy)

const readKeys = () => {
    if (!fs.existsSync(KEYS_FILE)) return {};
    try {
        return JSON.parse(fs.readFileSync(KEYS_FILE, 'utf8'));
    } catch (e) {
        return {};
    }
};

const writeKeys = (data) => {
    fs.writeFileSync(KEYS_FILE, JSON.stringify(data, null, 2), 'utf8');
};

app.use(session({
    secret: 'AdminSecretKey2026',
    resave: false,
    saveUninitialized: true,
    cookie: { maxAge: 3600000 }
}));

app.use(express.static(path.join(__dirname, 'public')));

const requireLogin = (req, res, next) => {
    if (req.session.isAdmin) next();
    else res.redirect('/login');
};

app.get('/', requireLogin, (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/login', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'login.html'));
});

app.post('/api/login', (req, res) => {
    const { username, password } = req.body;
    if (username === 'AdminTung' && password === 'yeusuongnhat') {
        req.session.isAdmin = true;
        res.json({ success: true });
    } else {
        res.json({ success: false, message: "Sai tài khoản hoặc mật khẩu!" });
    }
});

app.get('/logout', (req, res) => {
    req.session.destroy();
    res.redirect('/login');
});

// 🟩 API TẠO KEY
app.post('/api/generate-key', (req, res) => {
    if (!req.session.isAdmin) return res.status(401).json({ success: false, message: "Phiên hết hạn!" });
    
    const { duration } = req.body;
    const randomString = Math.random().toString(36).substring(2, 10).toUpperCase();
    const keyCode = `LICENSE-${duration}H-${randomString}`;
    
    const keysDb = readKeys();
    keysDb[keyCode] = {
        duration: parseInt(duration),
        createdAt: new Date().toISOString(),
        usedIps: [] // 🔄 Đổi thành mảng rỗng để chứa được danh sách nhiều IP máy
    };
    writeKeys(keysDb);

    res.json({ success: true, key: keyCode });
});

// 🌐 API KIỂM TRA KEY (Hỗ trợ nhiều máy)
app.post('/api/check-key', (req, res) => {
    const { key } = req.body;
    let clientIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress;
    if (clientIp === '::1' || clientIp === '::ffff:127.0.0.1') {
        clientIp = '127.0.0.1';
    }

    if (!key) return res.json({ success: false, message: "Vui lòng cung cấp Key!" });

    const keysDb = readKeys();
    if (!keysDb[key]) return res.json({ success: false, message: "Key không tồn tại!" });

    const keyInfo = keysDb[key];
    
    // Khởi tạo mảng bảo vệ phòng trường hợp file cũ chứa null
    if (!keyInfo.usedIps) {
        keyInfo.usedIps = [];
    }

    // 1. Nếu máy này ĐÃ nằm trong danh sách được duyệt trước đó
    if (keyInfo.usedIps.includes(clientIp)) {
        return res.json({ 
            success: true, 
            message: `Key hợp lệ! Máy của bạn nằm trong danh sách thiết bị được cấp phép.` 
        });
    }

    // 2. Nếu máy này CHƯA có trong danh sách -> Kiểm tra xem còn suất trống không
    if (keyInfo.usedIps.length < MAX_DEVICES) {
        keyInfo.usedIps.push(clientIp); // Thêm IP máy mới vào danh sách khóa chung
        writeKeys(keysDb);
        return res.json({ 
            success: true, 
            message: `Kích hoạt thiết bị mới thành công! Số máy đã dùng: ${keyInfo.usedIps.length}/${MAX_DEVICES}` 
        });
    } else {
        // 3. Nếu đã hết lượt đăng ký thiết bị mới
        return res.json({ 
            success: false, 
            message: `Key này đã đạt giới hạn tối đa ${MAX_DEVICES} máy sử dụng! Không thể kích hoạt thêm thiết bị mới.` 
        });
    }
});

const PORT = 8080;
app.listen(PORT, () => {
    console.log(`🚀 Server đa thiết bị đang chạy tại: http://localhost:${PORT}`);
});