import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import Database from "better-sqlite3";
import dotenv from "dotenv";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const db = new Database("razif.db");

// Initialize Database
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE,
    email TEXT UNIQUE,
    phone TEXT UNIQUE,
    ip_address TEXT,
    password_hash TEXT,
    avatar_url TEXT,
    status TEXT DEFAULT 'offline',
    last_seen DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    sender_id TEXT,
    receiver_id TEXT,
    content TEXT,
    type TEXT DEFAULT 'text',
    media_url TEXT,
    is_encrypted INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(sender_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS stories (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    media_url TEXT,
    caption TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    expires_at DATETIME,
    FOREIGN KEY(user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS contacts (
    user_id TEXT,
    contact_id TEXT,
    PRIMARY KEY(user_id, contact_id),
    FOREIGN KEY(user_id) REFERENCES users(id),
    FOREIGN KEY(contact_id) REFERENCES users(id)
  );
`);

async function startServer() {
  const app = express();
  const httpServer = createServer(app);
  const io = new Server(httpServer, {
    cors: {
      origin: "*",
    },
  });

  app.use(express.json());

  // API Routes
  app.post("/api/auth/register", (req, res) => {
    const { id, username, email, phone, ip } = req.body;
    try {
      const stmt = db.prepare("INSERT INTO users (id, username, email, phone, ip_address) VALUES (?, ?, ?, ?, ?)");
      stmt.run(id, username, email, phone, ip);
      res.json({ success: true });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  app.get("/api/users", (req, res) => {
    const users = db.prepare("SELECT id, username, avatar_url, status, last_seen FROM users").all();
    res.json(users);
  });

  app.get("/api/messages/:userId/:otherId", (req, res) => {
    const { userId, otherId } = req.params;
    const messages = db.prepare(`
      SELECT * FROM messages 
      WHERE (sender_id = ? AND receiver_id = ?) 
      OR (sender_id = ? AND receiver_id = ?)
      ORDER BY created_at ASC
    `).all(userId, otherId, otherId, userId);
    res.json(messages);
  });

  app.get("/api/stories", (req, res) => {
    const now = new Date().toISOString();
    const stories = db.prepare(`
      SELECT stories.*, users.username, users.avatar_url 
      FROM stories 
      JOIN users ON stories.user_id = users.id 
      WHERE expires_at > ?
    `).all(now);
    res.json(stories);
  });

  // Socket.io logic
  io.on("connection", (socket) => {
    console.log("User connected:", socket.id);

    socket.on("join", (userId) => {
      socket.join(userId);
      db.prepare("UPDATE users SET status = 'online' WHERE id = ?").run(userId);
      io.emit("user_status", { userId, status: "online" });
    });

    socket.on("send_message", (msg) => {
      const { id, sender_id, receiver_id, content, type, media_url } = msg;
      db.prepare("INSERT INTO messages (id, sender_id, receiver_id, content, type, media_url) VALUES (?, ?, ?, ?, ?, ?)")
        .run(id, sender_id, receiver_id, content, type, media_url);
      
      io.to(receiver_id).emit("receive_message", msg);
      socket.emit("message_sent", msg);
    });

    // WebRTC Signaling
    socket.on("call_user", (data) => {
      io.to(data.userToCall).emit("call_incoming", {
        signal: data.signalData,
        from: data.from,
        name: data.name
      });
    });

    socket.on("answer_call", (data) => {
      io.to(data.to).emit("call_accepted", data.signal);
    });

    socket.on("webrtc_signal", (data) => {
      io.to(data.to).emit("webrtc_signal", {
        from: data.from,
        signal: data.signal
      });
    });

    socket.on("end_call", (data) => {
      io.to(data.to).emit("call_ended");
    });

    socket.on("disconnect", () => {
      console.log("User disconnected");
      // Ideally track which user disconnected and update status
    });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  const PORT = 3000;
  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`RAZIF Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
