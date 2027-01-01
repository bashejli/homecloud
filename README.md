<div align="center">

<img src="public/logo.svg" width="96" alt="HomeCloud logo">

# HomeCloud

**Turn your Windows PC into your own private cloud.**
Free, open source, no subscriptions. Your files stay on your own disk.

[![Download](https://img.shields.io/badge/⬇_Download-for_Windows-2563eb?style=for-the-badge)](https://github.com/bashejli/homecloud/releases/latest/download/HomeCloud-Setup.exe)
[![Website](https://img.shields.io/badge/🌐_Visit-Website-111827?style=for-the-badge)](https://gethomecloud.vercel.app)

Made by [bashejli](https://github.com/bashejli)

</div>

---

## ✨ Features

**Files**
- Folder tree, search, light and dark mode
- Drag and drop and resumable uploads; files already in the folder are skipped
- Open photos, videos and PDFs with one tap
- Select many items: download as ZIP, move, copy, delete
- Folder picker for Move and Copy
- Recycle Bin that keeps deleted items for 30 days

**Photos and videos**
- Gallery grouped by month, with swipe, albums and favorites
- iPhone HEIC photos and video thumbnails
- Lighter previews so media opens faster on phones

**Sharing**
- **Everyone** folder for all users
- Share a folder with one person (view or edit)
- Links for files and folders, with password and expiry

**Phone and PC**
- Add to the iPhone home screen like an app
- Background uploads on Android (HTTPS required, experimental)
- Runs in the Windows tray, with a QR code to connect your phone
- Multiple users, permissions, password reset, dashboard

## 💿 Installation
1. [Download the installer](https://github.com/bashejli/homecloud/releases/latest/download/HomeCloud-Setup.exe) and run it.
2. It is not signed, so Windows may warn you. Choose **More info → Run anyway** only if you downloaded it from this repository.
3. Create the first account on the PC. It becomes the admin.

HomeCloud runs as an icon near the clock (maybe hidden under `^`).

## 📱 Connect your phone
Right-click the tray icon, choose **Connect phone (QR code)** and scan it.

On iPhone, open your `https` address and choose **Share → Add to Home Screen**.

At home, the Wi-Fi address is usually fastest. It is not encrypted, so use it only on trusted networks. Never forward port 3000 on your router.

## 🌍 Access from anywhere
Install [Tailscale](https://tailscale.com) on the PC, sign in, then run in PowerShell as Administrator:

```powershell
winget install --id Tailscale.Tailscale
& "C:\Program Files\Tailscale\tailscale.exe" serve --bg 3000
```

Follow the link it shows to enable HTTPS. With **Serve**, your phone needs Tailscale signed in to the same account.

To open HomeCloud **without Tailscale on the phone**, use Funnel:

```powershell
& "C:\Program Files\Tailscale\tailscale.exe" funnel --bg 3000
```

> ⚠️ Funnel exposes your sign-in page to the whole internet. Use a long, unique password for every account.

Go private again:

```powershell
& "C:\Program Files\Tailscale\tailscale.exe" funnel reset
& "C:\Program Files\Tailscale\tailscale.exe" serve --bg 3000
```

## 👥 Users and passwords
- The admin adds users and controls **Can edit** and **Can delete**.
- Change your password under **Dashboard**.
- Forgot the admin password? On the PC, open `http://localhost:3000/recover.html`.

## 💾 Data and backups
- `C:\Users\<you>\HomeCloud` holds files, accounts and previews.
- `C:\Users\<you>\.homecloud-trash` holds the Recycle Bin.

To back up, exit HomeCloud and copy the `HomeCloud` folder.

## ⚠️ Known limitations
- The PC must be on and awake.
- Folders shared with a person are not included in their Gallery or search.
- iPhone cannot upload in the background from a browser.
- New videos play in original quality until their preview is ready.

## 👩‍💻 Development
Requires Windows and Node.js 24+.

```bash
git clone https://github.com/bashejli/homecloud.git
cd homecloud
npm install
npm start
```

Build the installer with [Inno Setup](https://jrsoftware.org/isinfo.php):

```powershell
powershell -ExecutionPolicy Bypass -File installer\build.ps1
```

## 📄 License
[MIT](LICENSE) © bashejli. The installer includes Node.js and a GPL build of FFmpeg, which keep their own licenses.