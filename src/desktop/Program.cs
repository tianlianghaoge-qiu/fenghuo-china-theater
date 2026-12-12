using System;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace FenghuoDesktop
{
    internal static class Program
    {
        [DllImport("user32.dll")]
        private static extern bool SetProcessDPIAware();

        [STAThread]
        private static void Main()
        {
            SetProcessDPIAware();
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new MainForm());
        }
    }

    internal sealed class MainForm : Form
    {
        [DllImport("dwmapi.dll")]
        private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int value, int size);

        private WebView2 web;
        private readonly string gameDir;
        private FormBorderStyle restoreBorder;
        private FormWindowState restoreState;
        private bool fullscreen;

        public MainForm()
        {
            gameDir = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "game");
            Text = "烽火 · 中国战场 — 桌面战术版";
            StartPosition = FormStartPosition.CenterScreen;
            ClientSize = new Size(1440, 900);
            MinimumSize = new Size(1180, 700);
            WindowState = FormWindowState.Maximized;
            BackColor = Color.FromArgb(15, 16, 12);
            DoubleBuffered = true;
            KeyPreview = true;
            Icon = LoadIcon();

            web = new WebView2();
            web.Dock = DockStyle.Fill;
            web.DefaultBackgroundColor = Color.FromArgb(15, 16, 12);
            Controls.Add(web);
            Load += async delegate { await InitWebView(); };
        }

        protected override void OnHandleCreated(EventArgs e)
        {
            base.OnHandleCreated(e);
            try
            {
                int dark = 1;
                if (DwmSetWindowAttribute(Handle, 20, ref dark, sizeof(int)) != 0)
                    DwmSetWindowAttribute(Handle, 19, ref dark, sizeof(int));
                int caption = 0x0014130F;
                DwmSetWindowAttribute(Handle, 35, ref caption, sizeof(int));
                int text = 0x00D8C7A8;
                DwmSetWindowAttribute(Handle, 36, ref text, sizeof(int));
            }
            catch { /* Windows 10 without DWM attributes */ }
        }

        private void ToggleFullscreen()
        {
            if (!fullscreen)
            {
                restoreBorder = FormBorderStyle;
                restoreState = WindowState;
                WindowState = FormWindowState.Normal;
                FormBorderStyle = FormBorderStyle.None;
                WindowState = FormWindowState.Maximized;
                fullscreen = true;
            }
            else
            {
                WindowState = FormWindowState.Normal;
                FormBorderStyle = restoreBorder == FormBorderStyle.None ? FormBorderStyle.Sizable : restoreBorder;
                WindowState = restoreState;
                fullscreen = false;
            }
        }

        private static Icon LoadIcon()
        {
            try
            {
                string path = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "app.ico");
                return File.Exists(path) ? new Icon(path) : null;
            }
            catch { return null; }
        }

        private async Task InitWebView()
        {
            try
            {
                string dataDir = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "FenghuoFrontline", "WebView2");
                Directory.CreateDirectory(dataDir);
                CoreWebView2Environment env = await CoreWebView2Environment.CreateAsync(null, dataDir);
                await web.EnsureCoreWebView2Async(env);
                CoreWebView2 core = web.CoreWebView2;
                core.Settings.AreDevToolsEnabled = false;
                core.Settings.AreDefaultContextMenusEnabled = false;
                core.Settings.IsStatusBarEnabled = false;
                core.Settings.IsZoomControlEnabled = false;
                core.Settings.IsPasswordAutosaveEnabled = false;
                core.Settings.IsGeneralAutofillEnabled = false;
                core.Settings.AreHostObjectsAllowed = false;
                core.Settings.AreDefaultScriptDialogsEnabled = false;
                core.Settings.IsSwipeNavigationEnabled = false;
                core.Settings.AreBrowserAcceleratorKeysEnabled = false;
                core.SetVirtualHostNameToFolderMapping(
                    "frontline.local", gameDir, CoreWebView2HostResourceAccessKind.Allow);
                await core.AddScriptToExecuteOnDocumentCreatedAsync(
                    "window.__DESKTOP__ = true;");
                core.WebMessageReceived += OnWebMessage;
                core.PermissionRequested += delegate(object sender, CoreWebView2PermissionRequestedEventArgs e)
                {
                    e.State = CoreWebView2PermissionState.Deny;
                };
                core.DownloadStarting += delegate(object sender, CoreWebView2DownloadStartingEventArgs e)
                {
                    e.Cancel = true;
                };
                core.NewWindowRequested += delegate(object sender, CoreWebView2NewWindowRequestedEventArgs e)
                {
                    e.Handled = true;
                };
                core.NavigationStarting += delegate(object sender, CoreWebView2NavigationStartingEventArgs e)
                {
                    Uri uri;
                    if (Uri.TryCreate(e.Uri, UriKind.Absolute, out uri) &&
                        uri.Scheme == "https" && uri.Host == "frontline.local")
                    {
                        return;
                    }
                    if (e.Uri.StartsWith("about:", StringComparison.OrdinalIgnoreCase)) return;
                    e.Cancel = true;
                };
                core.Navigate("https://frontline.local/china.html?desktop=1");
            }
            catch (Exception ex)
            {
                MessageBox.Show(
                    "无法启动桌面渲染器（WebView2）。\r\n\r\n请确认已安装 Microsoft Edge WebView2 Runtime，然后重试。\r\n\r\n" + ex.Message,
                    "烽火 · 中国战场",
                    MessageBoxButtons.OK, MessageBoxIcon.Error);
                Close();
            }
        }

        private void OnWebMessage(object sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            string message = e.WebMessageAsJson ?? string.Empty;
            if (InvokeRequired)
            {
                BeginInvoke(new Action(delegate { HandleWebMessage(message); }));
                return;
            }
            HandleWebMessage(message);
        }

        private void HandleWebMessage(string message)
        {
            if (message.IndexOf("\"action\":\"fullscreen\"", StringComparison.OrdinalIgnoreCase) >= 0)
            {
                ToggleFullscreen();
            }
            else if (message.IndexOf("\"action\":\"close\"", StringComparison.OrdinalIgnoreCase) >= 0)
            {
                Close();
            }
            else if (message.IndexOf("\"action\":\"minimize\"", StringComparison.OrdinalIgnoreCase) >= 0)
            {
                WindowState = FormWindowState.Minimized;
            }
        }
    }
}
