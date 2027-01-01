[Setup]
AppName=HomeCloud
AppVersion=0.8.0
DefaultDirName={autopf}\HomeCloud
DefaultGroupName=HomeCloud
PrivilegesRequired=lowest
AppMutex=HomeCloudTray
OutputDir=..\dist
OutputBaseFilename=HomeCloud-Setup
Compression=lzma2
SolidCompression=yes
SetupIconFile=logo.ico
UninstallDisplayIcon={app}\HomeCloud.exe

[Tasks]
Name: "autostart"; Description: "Start HomeCloud automatically with Windows"
Name: "desktopicon"; Description: "Create a desktop icon"

[InstallDelete]
Type: files; Name: "{app}\start.cmd"

[Files]
Source: "..\build\*"; DestDir: "{app}"; Flags: recursesubdirs createallsubdirs ignoreversion

[Icons]
Name: "{group}\HomeCloud"; Filename: "{app}\HomeCloud.exe"; WorkingDir: "{app}"
Name: "{userdesktop}\HomeCloud"; Filename: "{app}\HomeCloud.exe"; WorkingDir: "{app}"; Tasks: desktopicon
Name: "{userstartup}\HomeCloud"; Filename: "{app}\HomeCloud.exe"; Parameters: "--background"; WorkingDir: "{app}"; Tasks: autostart

[Run]
Filename: "{app}\HomeCloud.exe"; Description: "Start HomeCloud"; Flags: postinstall nowait