# 🚀 Deploy Signaling Server (FREE)

## Option 1: Render.com (RECOMMENDED - FREE)

### Steps:
1. **Create account**: https://render.com (Free)
2. **New Web Service** → Connect GitHub repo
3. **Settings**:
   - Build Command: `npm install`
   - Start Command: `npm start`
   - Plan: **Free**
4. **Deploy** → Get URL like `https://beamwindow-signaling.onrender.com`

**Benefits:**
✅ FREE forever
✅ Auto SSL certificate
✅ Auto deploys on git push
✅ No credit card required

---

## Option 2: Railway.app (FREE Tier)

### Steps:
1. **Create account**: https://railway.app
2. **New Project** → Deploy from GitHub
3. **Auto-detects** Node.js
4. **Deploy** → Get URL

**Benefits:**
✅ FREE $5/month credit
✅ Simple deployment
✅ Great dashboard

---

## Option 3: Fly.io (FREE Tier)

### Steps:
```bash
# Install Fly CLI
curl -L https://fly.io/install.sh | sh

# Login
fly auth login

# Deploy
fly launch
fly deploy
```

**Benefits:**
✅ FREE tier available
✅ Global CDN
✅ Command-line deployment

---

## Option 4: Heroku (FREE with Credit Card)

### Steps:
```bash
# Install Heroku CLI
brew tap heroku/brew && brew install heroku

# Login
heroku login

# Create app
heroku create beamwindow-signaling

# Deploy
git push heroku main
```

**Benefits:**
✅ Well-known platform
✅ Easy to use
✅ Good documentation

---

## After Deployment

### Get Your Server URL
Example: `https://beamwindow-signaling.onrender.com`

### Test It
```bash
curl https://your-server-url.com
# Should return: {"status":"online","service":"BeamWindow Signaling Server"}
```

### Update Mobile App
In `www/index.html`, change:
```javascript
this.socket = io('http://localhost:3000');
```
To:
```javascript
this.socket = io('https://your-server-url.com');
```

### Sync to Mobile
```bash
npx cap sync
```

---

## 🎉 Done!

Your app now works WORLDWIDE between any devices!

