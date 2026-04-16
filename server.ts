import express from 'express';
import { createServer as createViteServer } from 'vite';
import { createServer } from 'http';
import { Server } from 'socket.io';
import path from 'path';

import { Role, User, Department, Task, ChatMessage, AttendanceRecord } from './src/shared/types.js';

// --- In-Memory DB ---
const db = {
  users: [
    { id: '1', name: 'المدير العام (CEO)', email: 'ieatd.academy@gmail.com', role: 'CEO', departmentIds: [] } as User,
    { id: '2', name: 'مدير التقنية', email: 'manager@example.com', role: 'Manager', departmentIds: ['dept-1'] } as User,
    { id: '3', name: 'موظف مبيعات', email: 'emp@example.com', role: 'Employee', departmentIds: ['dept-2'] } as User,
  ],
  departments: [
    { id: 'dept-1', name: 'تقنية المعلومات (IT)', managerIds: ['2'] } as Department,
    { id: 'dept-2', name: 'المبيعات والتسويق', managerIds: [] } as Department,
  ],
  tasks: [] as Task[],
  messages: [] as ChatMessage[],
  attendance: [] as AttendanceRecord[],
};

// --- API Router ---
const apiRouter = express.Router();

apiRouter.post('/login', express.json(), (req, res) => {
  const { email } = req.body;
  const user = db.users.find(u => u.email.toLowerCase() === email.toLowerCase());
  if (user) {
    res.json({ user });
  } else {
    res.status(401).json({ error: 'User not found' });
  }
});

apiRouter.get('/state', (req, res) => {
  res.json({
    users: db.users,
    departments: db.departments,
    tasks: db.tasks,
    messages: db.messages,
    attendance: db.attendance,
  });
});

async function startServer() {
  const app = express();
  const PORT = 3000;
  
  const httpServer = createServer(app);
  const io = new Server(httpServer, {
    cors: { origin: '*' }
  });

  io.on('connection', (socket) => {
    // Sync actions
    socket.on('action', (action) => {
      switch(action.type) {
        case 'ADD_DEPARTMENT':
          db.departments.push(action.payload);
          io.emit('state_update', { type: 'departments', data: db.departments });
          break;
        case 'ADD_USER':
          db.users.push(action.payload);
          io.emit('state_update', { type: 'users', data: db.users });
          break;
        case 'UPDATE_USER':
          db.users = db.users.map(u => u.id === action.payload.id ? action.payload : u);
          io.emit('state_update', { type: 'users', data: db.users });
          break;
        case 'ADD_TASK':
          db.tasks.push(action.payload);
          io.emit('state_update', { type: 'tasks', data: db.tasks });
          break;
        case 'UPDATE_TASK':
          db.tasks = db.tasks.map(t => t.id === action.payload.id ? action.payload : t);
          io.emit('state_update', { type: 'tasks', data: db.tasks });
          break;
        case 'DELETE_TASK':
          db.tasks = db.tasks.filter(t => t.id !== action.payload.id);
          io.emit('state_update', { type: 'tasks', data: db.tasks });
          break;
        case 'ADD_MESSAGE':
          db.messages.push(action.payload);
          io.emit('state_update', { type: 'messages', data: db.messages });
          break;
        case 'UPDATE_MESSAGE':
          db.messages = db.messages.map(m => m.id === action.payload.id ? action.payload : m);
          io.emit('state_update', { type: 'messages', data: db.messages });
          break;
        case 'DELETE_MESSAGE':
          db.messages = db.messages.map(m => m.id === action.payload.id ? { ...m, isDeleted: true, text: 'تم مسح هذه الرسالة' } : m);
          io.emit('state_update', { type: 'messages', data: db.messages });
          break;
        case 'RECORD_ATTENDANCE':
          const record = action.payload;
          const idx = db.attendance.findIndex(a => a.id === record.id);
          if (idx !== -1) {
             db.attendance[idx] = record;
          } else {
             db.attendance.push(record);
          }
          io.emit('state_update', { type: 'attendance', data: db.attendance });
          break;
      }
    });
  });

  app.use('/api', apiRouter);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
