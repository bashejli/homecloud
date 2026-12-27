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
- [Connect your phone](#-connect-your-phone-at-home)
- [Access from anywhere](#-access-from-anywhere-with-tailscale)
- [Sharing](#-sharing)
- [Users and passwords](#-users-and-passwords)
- [Data and backups](#-data-and-backups)
- [Troubleshooting](#-troubleshooting)
- [Development](#-development)

## ✨ Features

**Files**
- Folder tree, breadcrumbs, light and dark mode, works on phones
- Upload (button or drag and drop), download, rename, move, copy, delete
- Resumable uploads that retry when the connection drops
- Select many items: download as ZIP, move, copy, delete

**Gallery**
- Photos and videos with thumbnails, including iPhone HEIC photos
- Albums and favorites

**Sharing**
- **Everyone** folder, visible to all users
- Share a folder with a specific person (view or edit)
- Public links for files and folders, with password and expiry

**Administration**
- Multiple users with private storage and edit/delete permissions
- Change and reset passwords
- Dashboard: disk space, active users, uptime
- Runs in the background with a tray icon

## 🧠 How it works

HomeCloud is a small web server on your PC. Other devices open it in a browser.

```mermaid
flowchart LR
  Home[📱 Phone at home] -->|Wi-Fi| PC[💻 Your PC with HomeCloud]
  Away[📱 Phone away] -->|Tailscale, encrypted| PC
  PC --> Disk[(💾 Your disk)]
```

Your files are not uploaded to any HomeCloud server. Your PC must be on and awake.

## 💿 Installation
1. Click **Download for Windows** above and run `HomeCloud-Setup.exe`.
2. The installer is not signed, so Windows may warn you. Choose **More info → Run anyway** only if you downloaded it from this repository.
3. Choose whether HomeCloud should start with Windows.
4. Create the first account on the PC. It becomes the **admin**.

HomeCloud runs as an icon near the clock (it may be hidden under `^`). Right-click it to open HomeCloud, see phone addresses, open the files folder or exit.

## 📱 Connect your phone at home
1. Connect the phone to the same Wi-Fi as the PC.
2. Right-click the tray icon and choose **Phone addresses**.
3. Type the `http://192.168.x.x:3000` address into your phone's browser.

Allow access on **Private networks** only. Never forward port 3000 on your router. The local Wi-Fi connection is not encrypted, so use it only on networks you trust.

## 🌍 Access from anywhere with Tailscale

[Tailscale](https://tailscale.com) connects your own devices privately. No domain or router changes are needed. The Personal plan is free for non-commercial use.

**1. Install on the PC** and sign in from the tray icon:

```powershell
winget install --id Tailscale.Tailscale
```

**2. Turn on Serve** in PowerShell as Administrator, with HomeCloud running:

```powershell
& "C:\Program Files\Tailscale\tailscale.exe" serve --bg 3000
```

The first time, open the link it shows, keep **HTTPS certificates** checked, leave **Funnel** unchecked and confirm. Run the command again if needed. HTTPS certificates publish your device and network names in a public log.

**3. On the phone**, install Tailscale, sign in with the same account, turn it on and open your `https://your-pc.your-network.ts.net` address.

To turn it off:

```powershell
& "C:\Program Files\Tailscale\tailscale.exe" serve --https=443 off
```

## 🔗 Sharing

| Method | Who can see it | How |
|---|---|---|
| Everyone folder | All users | Put files inside **Everyone** |
| Share with a person | Only that user | **👥** next to your folder |
| Share link | Anyone who has the link and can reach your HomeCloud | **🔗** next to a file or folder |

- In **Everyone**, users with delete permission can also delete other people's files.
- Folders shared with a person do not appear in their Gallery yet.
- Folder links download as a ZIP file.

**Links for people without Tailscale** need Funnel (beta, with bandwidth limits):

```powershell
& "C:\Program Files\Tailscale\tailscale.exe" funnel --bg 3000
```

> ⚠️ Funnel exposes your whole HomeCloud, including the sign-in page, to the internet. Use strong passwords.

To go private again:

```powershell
& "C:\Program Files\Tailscale\tailscale.exe" funnel reset
& "C:\Program Files\Tailscale\tailscale.exe" serve --bg 3000
```

## 👥 Users and passwords
- The admin adds users under **Users** and controls **Can edit** and **Can delete**.
- Change your password under **Dashboard**.
- The admin can set a new password for any user.
- Forgot the admin password? On the PC, open `http://localhost:3000/recover.html`.

## 💾 Data and backups
Everything is in `C:\Users\<your name>\HomeCloud`:

| Item | Contents |
|---|---|
| `files` | The admin's files |
| `users` | Other users' files |
| `shared` | The Everyone folder |
| `homecloud.db` | Accounts, albums, sharing |
| `thumbs` | Cached previews |
| `server.log` | Latest server log |

To back up, choose **Exit** from the tray icon and copy the whole folder. Removing a user keeps their files on disk. Deleting a file is permanent. Anyone with access to the PC can read these files.

## 🛠 Troubleshooting

| Problem | Solution |
|---|---|
| `502` on the `ts.net` address | Start HomeCloud on the PC. |
| `tailscale` is not recognized | Use the full path shown above. |
| `unexpected state: NoState` | Check you are logged in, then restart the PC. |
| Phone cannot connect on Wi-Fi | Use the same network and check the firewall. |
| Upload stopped after closing the browser | Select the same file again. It resumes. |
| Some videos do not play | The browser may not support the format. Download the file. |
| HomeCloud stops immediately | Check `server.log`. Another program may use port 3000. |

## 👩‍💻 Development
Requires Windows and Node.js 24 or newer.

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

## 📄 License
HomeCloud's code is [MIT](LICENSE). The installer also includes Node.js and FFmpeg, which have their own licenses. The bundled FFmpeg build is licensed under the GPL.