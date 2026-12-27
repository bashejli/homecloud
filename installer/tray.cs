using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Text;
using System.Threading;
using System.Windows.Forms;

static class HomeCloudTray
{
    const string Url = "http://localhost:3000";
    static readonly object Gate = new object();
    static readonly StringBuilder Addresses = new StringBuilder();
    static volatile bool ready;

    [STAThread]
    static void Main(string[] args)
    {
        bool background = Array.IndexOf(args, "--background") >= 0;
        bool first;
        var mutex = new Mutex(true, "HomeCloudTray", out first);
        if (!first)
        {
            if (!background) Process.Start(Url);
            return;
        }

        string app = AppDomain.CurrentDomain.BaseDirectory;
        string data = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "HomeCloud");
        Directory.CreateDirectory(data);
        var log = new StreamWriter(Path.Combine(data, "server.log"), false) { AutoFlush = true };

        var node = new Process();
        node.StartInfo = new ProcessStartInfo(Path.Combine(app, "node.exe"), "src\\server.js")
        {
            WorkingDirectory = app,
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            StandardOutputEncoding = Encoding.UTF8,
            StandardErrorEncoding = Encoding.UTF8
        };
        DataReceivedEventHandler read = (s, e) =>
        {
            if (e.Data == null) return;
            lock (Gate)
            {
                log.WriteLine(e.Data);
                if (e.Data.StartsWith("HomeCloud is running")) ready = true;
                if (e.Data.StartsWith("On your phone:")) Addresses.AppendLine(e.Data);
            }
        };
        node.OutputDataReceived += read;
        node.ErrorDataReceived += read;
        node.Start();
        node.BeginOutputReadLine();
        node.BeginErrorReadLine();

        var icon = new NotifyIcon { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath), Text = "HomeCloud", Visible = true };
        var menu = new ContextMenuStrip();
        menu.Items.Add("Open HomeCloud", null, (s, e) => Process.Start(Url));
        menu.Items.Add("Phone addresses", null, (s, e) =>
        {
            string text;
            lock (Gate) text = Addresses.ToString();
            MessageBox.Show(text.Length > 0 ? text : "No network address found.", "HomeCloud");
        });
        menu.Items.Add("Open files folder", null, (s, e) => Process.Start(data));
        menu.Items.Add("Exit", null, (s, e) => Application.Exit());
        icon.ContextMenuStrip = menu;
        icon.DoubleClick += (s, e) => Process.Start(Url);

        bool opened = background;
        bool warned = false;
        var timer = new System.Windows.Forms.Timer { Interval = 1000 };
        timer.Tick += (s, e) =>
        {
            if (ready && !opened) { opened = true; Process.Start(Url); }
            if (node.HasExited && !warned)
            {
                warned = true;
                icon.ShowBalloonTip(10000, "HomeCloud stopped",
                    "See server.log in your HomeCloud folder.", ToolTipIcon.Error);
            }
        };
        timer.Start();

        Application.Run();

        timer.Stop();
        icon.Visible = false;
        if (!node.HasExited) { node.Kill(); node.WaitForExit(3000); }
        GC.KeepAlive(mutex);
    }
}