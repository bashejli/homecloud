[Setup]
AppName=HomeCloud
AppVersion=0.1.0
DefaultDirName={autopf}\HomeCloud
DefaultGroupName=HomeCloud
PrivilegesRequired=lowest
OutputDir=..\dist
OutputBaseFilename=HomeCloud-Setup
Compression=lzma2
SolidCompression=yes

[Tasks]
Name: "autostart"; Description: "Start HomeCloud automatically with Windows"
Name: "desktopicon"; Description: "Create a desktop icon"

[Files]
Source: "..\build\*"; DestDir: "{app}"; Flags: recursesubdirs createallsubdirs ignoreversion

[Icons]
Name: "{group}\HomeCloud"; Filename: "{app}\start.cmd"; WorkingDir: "{app}"
Name: "{userdesktop}\HomeCloud"; Filename: "{app}\start.cmd"; WorkingDir: "{app}"; Tasks: desktopicon
Name: "{userstartup}\HomeCloud"; Filename: "{app}\node.exe"; Parameters: "src\server.js"; WorkingDir: "{app}"; Flags: runminimized; Tasks: autostart

[Run]
Filename: "{app}\start.cmd"; Description: "Start HomeCloud"; Flags: postinstall shellexec nowait