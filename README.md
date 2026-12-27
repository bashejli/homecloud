<div align="center">

<img src="public/logo.svg" width="96" alt="HomeCloud logo">

# HomeCloud

**Turn your Windows PC into your own private cloud.**
Free, open source, no subscriptions. Your files stay on your own disk.

[![Download](https://img.shields.io/badge/⬇_Download-for_Windows-2563eb?style=for-the-badge)](https://github.com/bashejli/homecloud/releases/latest/download/HomeCloud-Setup.exe)
[![Website](https://img.shields.io/badge/🌐_Visit-Website-111827?style=for-the-badge)](https://gethomecloud.vercel.app)

</div>

---

## 📖 Contents
- [Features](#-features)
- [How it works](#-how-it-works)
- [Installation](#-installation)
- [Connect your phone at home](#-connect-your-phone-at-home)
- [Access from anywhere with Tailscale](#-access-from-anywhere-with-tailscale)
- [Public share links](#-public-share-links-optional)
- [Your data and backups](#-your-data-and-backups)
- [Troubleshooting](#-troubleshooting)
- [Development](#-development)

## ✨ Features
- **File manager:** upload, download, rename, copy, move, delete, folders
- **Resumable uploads:** if the connection drops, the upload continues where it stopped
- **Gallery:** photos and videos, albums and favorites
- **Multiple users:** private storage for each person, edit and delete permissions
- **Share links:** single files, with optional password and expiry date
- **Dashboard:** disk space, active users, server uptime

## 🧠 How it works

HomeCloud is a small web server that runs on your PC. Your phone, tablet or laptop opens it in a browser. No phone app is needed for HomeCloud itself.

```mermaid
flowchart LR
  Phone[📱 Phone browser] -->|Home Wi-Fi| PC[💻 Your PC running HomeCloud]
  Away[📱 Phone away from home] -->|Tailscale, encrypted| PC
  PC --> Disk[(💾 Your disk)]
```

- Files are **not** uploaded to any HomeCloud company or server.
- The website only presents the project and offers the download.
- Your PC must be **on and awake**.

## 💿 Installation
1. Click **Download for Windows** above.
2. Run `HomeCloud-Setup.exe`. Windows may warn you because the installer is not signed. Choose **More info → Run anyway** only if you downloaded it from this repository.
3. Choose whether HomeCloud should **start automatically with Windows**.
4. HomeCloud opens at `http://localhost:3000`.
5. Create the first account. It becomes the **admin** and can only be created on the PC itself.

> Keep the minimized HomeCloud window open. Closing it stops the server.
> There is no password reset yet, so keep your password safe.

## 📱 Connect your phone at home
1. Connect the phone to the **same Wi-Fi** as the PC.
2. Open the minimized HomeCloud window on the PC.
3. Find the line `On your phone: http://192.168.x.x:3000`.
4. Type that address into your phone's browser and sign in.

If Windows Firewall asks, allow access on **Private networks** only. Never forward port 3000 on your router.

## 🌍 Access from anywhere with Tailscale

[Tailscale](https://tailscale.com) creates a private, encrypted network between your own devices. You do not need a domain or router settings. The Personal plan is free for non-commercial use.

### Step 1: Install on the PC
Open **PowerShell** and run:

```powershell
winget install --id Tailscale.Tailscale
```

Open **Tailscale** from the Start menu. Click its icon near the clock (it may be hidden under `^`), choose **Log in** and sign in, for example with Google.

### Step 2: Check the connection
Open a **new PowerShell as Administrator**:

```powershell
& "C:\Program Files\Tailscale\tailscale.exe" status
```

You should see your PC name and an address starting with `100.`

### Step 3: Turn on Serve
Make sure HomeCloud is running, then run:

```powershell
& "C:\Program Files\Tailscale\tailscale.exe" serve --bg 3000
```

The first time, you may get a link. Open it, keep **HTTPS certificates** checked, leave **Funnel** unchecked and confirm. If the command does not finish on its own, run it again.

> HTTPS certificates publish your device and network names in a public log. Avoid personal information in your PC name.

You will get your private address, similar to:

```
https://your-pc.your-network.ts.net/
```

### Step 4: Set up the phone
1. Install **Tailscale** from the Play Store or App Store.
2. Sign in with the **same account** as on the PC.
3. Turn Tailscale **on**.
4. Open your `https://...ts.net` address. It now works on mobile data too.

### Turn it off
```powershell
& "C:\Program Files\Tailscale\tailscale.exe" serve --https=443 off
```

## 🔗 Public share links (optional)

With **Serve**, only your own Tailscale devices can open HomeCloud. To let other people open a share link, you can use **Funnel** (a beta feature with bandwidth limits):

```powershell
& "C:\Program Files\Tailscale\tailscale.exe" funnel --bg 3000
```

> ⚠️ Funnel makes your **whole HomeCloud**, including the sign-in page, reachable from the internet. Use strong passwords.

Create the share link while using the `ts.net` address, so the link contains it. To go private again:

```powershell
& "C:\Program Files\Tailscale\tailscale.exe" funnel reset
& "C:\Program Files\Tailscale\tailscale.exe" serve --bg 3000
```

## 💾 Your data and backups
Everything is stored in `C:\Users\<your name>\HomeCloud`:

| Item | Contents |
|---|---|
| `files` | The admin's files |
| `users` | Files of other users |
| `homecloud.db` | Accounts, albums, share links |

Back up this whole folder while HomeCloud is stopped. Anyone with access to the PC itself can open these files.

## 🛠 Troubleshooting

| Problem | Solution |
|---|---|
| `502` error on the `ts.net` address | HomeCloud is not running. Start it. |
| `tailscale` is not recognized | Use the full path shown above, or open a new PowerShell. |
| `unexpected state: NoState` | Wait a minute, check that you are logged in, or restart the PC. |
| Phone cannot connect on Wi-Fi | Use the same network and allow HomeCloud through the firewall. |
| Upload stopped after closing the browser | Select the same file again. It resumes. |
| Some iPhone photos or videos do not show | HEIC and some HEVC files are not supported in the gallery yet. |

## 👩‍💻 Development
Requires Node.js 24 or newer.

```bash
git clone https://github.com/bashejli/homecloud.git
cd homecloud
npm install
npm start
```

To build the installer, install [Inno Setup](https://jrsoftware.org/isinfo.php) and run:

```powershell
powershell -ExecutionPolicy Bypass -File installer\build.ps1
```

Contributions are welcome through issues and pull requests.

## 📄 License
[MIT](LICENSE)