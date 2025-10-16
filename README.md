# BeamWindow Signaling Server

WebRTC signaling server for BeamWindow file transfer application.

## Features

- ✅ WebRTC signaling (offer/answer/ICE)
- ✅ Room management
- ✅ Auto cleanup of old rooms
- ✅ Health check endpoint
- ✅ Metrics endpoint
- ✅ CORS enabled
- ✅ Production ready

## Local Development

```bash
npm install
npm start
```

Server runs on http://localhost:3000

## Deploy to Render.com (FREE)

1. Push to GitHub
2. Connect to Render.com
3. Auto-deploys on every push
4. Free SSL certificate included

## Endpoints

- `GET /` - Health check
- `GET /metrics` - Server metrics
- WebSocket events: create-room, join-room, offer, answer, ice-candidate

## Environment Variables

- `PORT` - Server port (default: 3000)

