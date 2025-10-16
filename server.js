const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');

const app = express();
const server = http.createServer(app);

// Configure CORS for production
app.use(cors({
    origin: '*',
    methods: ['GET', 'POST'],
    credentials: true
}));

const io = socketIo(server, {
    cors: {
        origin: '*',
        methods: ['GET', 'POST'],
        credentials: true
    },
    pingTimeout: 60000,
    pingInterval: 25000,
    maxHttpBufferSize: 1e8, // 100MB max message size
    transports: ['websocket', 'polling'],
    allowUpgrades: true,
    perMessageDeflate: {
        threshold: 1024 // Compress messages > 1KB
    },
    httpCompression: {
        threshold: 1024
    }
});

const PORT = process.env.PORT || 3000;

// Store active rooms
let rooms = {}; // { roomCode: { hostSocketId: '...', peerSocketId: '...' } }
let rateLimits = {}; // Rate limiting per socket

// Rate limiting middleware
function checkRateLimit(socketId, action, limit = 10, window = 60000) {
    const key = `${socketId}:${action}`;
    const now = Date.now();
    
    if (!rateLimits[key]) {
        rateLimits[key] = { count: 0, resetTime: now + window };
    }
    
    if (now > rateLimits[key].resetTime) {
        rateLimits[key] = { count: 0, resetTime: now + window };
    }
    
    rateLimits[key].count++;
    
    if (rateLimits[key].count > limit) {
        return false; // Rate limit exceeded
    }
    
    return true;
}

// Validate room code format
function isValidRoomCode(code) {
    return typeof code === 'string' && 
           /^[A-Z0-9]{4}$/.test(code) &&
           code.length === 4;
}

// Health check endpoint
app.get('/', (req, res) => {
    res.json({
        status: 'online',
        service: 'BeamWindow Signaling Server',
        version: '1.0.0',
        activeRooms: Object.keys(rooms).length,
        uptime: process.uptime()
    });
});

// Metrics endpoint
app.get('/metrics', (req, res) => {
    res.json({
        activeRooms: Object.keys(rooms).length,
        rooms: Object.keys(rooms),
        uptime: process.uptime(),
        memoryUsage: process.memoryUsage()
    });
});

io.on('connection', (socket) => {
    console.log(`✅ New client connected: ${socket.id}`);

    // Create a new room with security
    socket.on('create-room', (roomCode) => {
        // Rate limiting
        if (!checkRateLimit(socket.id, 'create-room', 5, 60000)) {
            socket.emit('rate-limit-exceeded');
            console.log(`⚠️  Rate limit exceeded for ${socket.id}`);
            return;
        }
        
        // Validate room code
        if (!isValidRoomCode(roomCode)) {
            socket.emit('invalid-room-code');
            console.log(`⚠️  Invalid room code: ${roomCode}`);
            return;
        }
        
        if (rooms[roomCode]) {
            socket.emit('room-exists', roomCode);
            console.log(`⚠️  Room ${roomCode} already exists`);
            return;
        }
        
        rooms[roomCode] = { 
            hostSocketId: socket.id, 
            peerSocketId: null,
            createdAt: Date.now()
        };
        
        socket.join(roomCode);
        socket.emit('room-created', roomCode);
        console.log(`🏠 Room ${roomCode} created by ${socket.id}`);
    });

    // Join an existing room with security
    socket.on('join-room', (roomCode) => {
        // Rate limiting
        if (!checkRateLimit(socket.id, 'join-room', 10, 60000)) {
            socket.emit('rate-limit-exceeded');
            console.log(`⚠️  Rate limit exceeded for ${socket.id}`);
            return;
        }
        
        // Validate room code
        if (!isValidRoomCode(roomCode)) {
            socket.emit('invalid-room-code');
            console.log(`⚠️  Invalid room code: ${roomCode}`);
            return;
        }
        
        if (!rooms[roomCode]) {
            socket.emit('room-not-found', roomCode);
            console.log(`❌ Room ${roomCode} not found`);
            return;
        }
        
        if (rooms[roomCode].peerSocketId) {
            socket.emit('room-full', roomCode);
            console.log(`⚠️  Room ${roomCode} is full`);
            return;
        }
        
        rooms[roomCode].peerSocketId = socket.id;
        socket.join(roomCode);
        socket.emit('room-joined', roomCode);
        
        // Notify host that peer joined
        io.to(rooms[roomCode].hostSocketId).emit('user-joined', { 
            roomCode, 
            peerId: socket.id 
        });
        
        console.log(`👥 User ${socket.id} joined room ${roomCode}`);
        
        // Both connected, signal them to start WebRTC
        io.to(rooms[roomCode].hostSocketId).emit('connection-ready');
        io.to(rooms[roomCode].peerSocketId).emit('connection-ready');
        console.log(`🚀 Room ${roomCode} ready for WebRTC connection`);
    });

    // Forward WebRTC offer
    socket.on('offer', ({ roomCode, offer }) => {
        const room = rooms[roomCode];
        if (room && room.peerSocketId) {
            io.to(room.peerSocketId).emit('offer', offer);
            console.log(`📤 Offer forwarded in room ${roomCode}`);
        }
    });

    // Forward WebRTC answer
    socket.on('answer', ({ roomCode, answer }) => {
        const room = rooms[roomCode];
        if (room && room.hostSocketId) {
            io.to(room.hostSocketId).emit('answer', answer);
            console.log(`📥 Answer forwarded in room ${roomCode}`);
        }
    });

    // Forward ICE candidates
    socket.on('ice-candidate', ({ roomCode, candidate }) => {
        const room = rooms[roomCode];
        if (room) {
            const targetSocketId = (socket.id === room.hostSocketId) 
                ? room.peerSocketId 
                : room.hostSocketId;
            
            if (targetSocketId) {
                io.to(targetSocketId).emit('ice-candidate', candidate);
                console.log(`🧊 ICE candidate forwarded in room ${roomCode}`);
            }
        }
    });

    // Handle disconnect
    socket.on('disconnect', () => {
        console.log(`❌ Client disconnected: ${socket.id}`);
        
        // Find and clean up rooms
        for (const roomCode in rooms) {
            const room = rooms[roomCode];
            
            if (room.hostSocketId === socket.id || room.peerSocketId === socket.id) {
                // Notify the other party
                const otherSocketId = (room.hostSocketId === socket.id) 
                    ? room.peerSocketId 
                    : room.hostSocketId;
                
                if (otherSocketId) {
                    io.to(otherSocketId).emit('user-left', { 
                        roomCode, 
                        disconnectedId: socket.id 
                    });
                }
                
                // Delete the room
                delete rooms[roomCode];
                console.log(`🗑️  Room ${roomCode} dissolved`);
                break;
            }
        }
    });

    // Ping/Pong for connection health
    socket.on('ping', () => {
        socket.emit('pong');
    });
});

// Clean up old rooms and rate limits
setInterval(() => {
    const now = Date.now();
    const oneHour = 60 * 60 * 1000;
    
    // Clean old rooms
    for (const roomCode in rooms) {
        if (now - rooms[roomCode].createdAt > oneHour) {
            delete rooms[roomCode];
            console.log(`🧹 Cleaned up old room: ${roomCode}`);
        }
    }
    
    // Clean old rate limit entries
    for (const key in rateLimits) {
        if (now > rateLimits[key].resetTime + 60000) {
            delete rateLimits[key];
        }
    }
    
    console.log(`📊 Active rooms: ${Object.keys(rooms).length}, Rate limits: ${Object.keys(rateLimits).length}`);
}, 10 * 60 * 1000); // Run every 10 minutes

// Memory monitoring
setInterval(() => {
    const usage = process.memoryUsage();
    const usedMB = Math.round(usage.heapUsed / 1024 / 1024);
    if (usedMB > 200) { // Alert if using > 200MB
        console.warn(`⚠️  High memory usage: ${usedMB}MB`);
    }
}, 5 * 60 * 1000); // Every 5 minutes

// Error handling
server.on('error', (error) => {
    console.error('❌ Server error:', error);
});

process.on('uncaughtException', (error) => {
    console.error('❌ Uncaught exception:', error);
});

process.on('unhandledRejection', (reason, promise) => {
    console.error('❌ Unhandled rejection at:', promise, 'reason:', reason);
});

// Start server
server.listen(PORT, () => {
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('🚀 BeamWindow Signaling Server');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(`📡 Server running on port ${PORT}`);
    console.log(`🌍 Health check: http://localhost:${PORT}`);
    console.log(`📊 Metrics: http://localhost:${PORT}/metrics`);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
});

